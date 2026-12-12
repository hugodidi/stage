"""STAGE desktop session. Only the local, temporary browser context is managed."""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

from stage_displays import platform_displays


def confirm(message):
    """Ask outside the deck before changing the desktop's display layout."""
    if sys.platform == 'win32':
        import ctypes
        return ctypes.windll.user32.MessageBoxW(None, message, 'STAGE', 0x124) == 6
    if sys.platform == 'linux' and shutil.which('zenity'):
        return subprocess.run(['zenity', '--question', '--title=STAGE', '--no-markup',
                               '--text='+message]).returncode == 0
    try:
        from tkinter import Tk, messagebox
        root = Tk()
        root.withdraw()
        try:
            return messagebox.askyesno('STAGE', message, parent=root)
        finally:
            root.destroy()
    except Exception as error:
        print(f'No se pudo pedir confirmación: {error}', file=sys.stderr)
        return False


def browser_session(page, url):
    # The window-management permission is scoped to the loopback origin of this run.
    # A persistent context is the browser's default context. Chrome rejects that context's id in
    # Browser.* commands ("Failed to find browser context"), and omitting the id targets it.
    session = page.context.new_cdp_session(page)
    session.send('Browser.setDownloadBehavior', {'behavior':'default'})
    session.send('Browser.setPermission', {
        'origin':url, 'permission':{'name':'window-management'}, 'setting':'granted'})
    page.context.add_init_script('window.stageDesktop = true')
    return session


def screens(page):
    return page.evaluate("""async () => {
        const details = await getScreenDetails()
        return details.screens.map(s=>({left:s.left,top:s.top,width:s.width,height:s.height,
            primary:s.isPrimary,internal:s.isInternal,current:s===details.currentScreen}))
    }""")


def target_screens(available):
    primary = next((s for s in available if s['primary']), None)
    if not primary:
        return None
    separate = [s for s in available if
                s['left'] >= primary['left']+primary['width'] or
                s['top'] >= primary['top']+primary['height'] or
                s['left']+s['width'] <= primary['left'] or
                s['top']+s['height'] <= primary['top']]
    if not separate:
        return None
    return primary, max(separate, key=lambda s: (not s['internal'], s['width']*s['height']))


def position(session, screen):
    from playwright.sync_api import Error
    try:
        info = session.send('Browser.getWindowForTarget')
        window = info['windowId']
        if info['bounds']['windowState'] != 'normal':
            session.send('Browser.setWindowBounds', {'windowId':window, 'bounds':{'windowState':'normal'}})
        bounds = {key:screen[key] for key in ('left','top','width','height')}
        session.send('Browser.setWindowBounds', {'windowId':window, 'bounds':bounds})
    except Error as error:
        # Wayland may permit targeted fullscreen but refuse absolute coordinates.
        print(f'Posición de ventana no disponible: {error}', file=sys.stderr)


class Projection:
    def __init__(self, page, session, displays, ask=confirm):
        self.page, self.session, self.displays, self.ask = page, session, displays, ask
        self.restore = None

    def close(self):
        if self.restore:
            restore, self.restore = self.restore, None
            try:
                self.report('restored')
            except Exception:
                pass  # The presenter page may already be gone.
            try:
                restore()
            except Exception as error:
                print(f'No se pudo restaurar la duplicación: {error}', file=sys.stderr)

    def report(self, status):
        if not self.page.is_closed():
            self.page.evaluate('status=>window.dispatchEvent(new CustomEvent("stage-display",{detail:status}))', status)

    def start(self, popup):
        self.report('checking')
        targets = target_screens(screens(self.page))
        if not targets and self.displays:
            try:
                token = self.displays.clone()
            except Exception as error:
                print(f'No se pudo consultar la duplicación: {error}', file=sys.stderr)
                token = None
            if token is not None and self.ask(
                    'Las pantallas están duplicadas. ¿Extender el escritorio temporalmente para '
                    'proyectar y volver a duplicarlo cuando se cierre la ventana pública?'):
                if popup.is_closed():
                    return
                self.restore = self.displays.extend(token)
                deadline = time.monotonic()+6
                while not targets and time.monotonic() < deadline:
                    self.page.wait_for_timeout(150)
                    targets = target_screens(screens(self.page))
        if not targets:
            self.close()
            self.report('manual')
            return
        primary, external = targets
        if not primary['current']:
            position(self.session, primary)
        public = popup.context.new_cdp_session(popup)
        try:
            position(public, external)
        finally:
            public.detach()
        popup.bring_to_front()
        # The compositor may ignore absolute window coordinates (notably on Wayland).
        # Target the ScreenDetailed explicitly as well, and check the actual result.
        fullscreen = popup.evaluate("""async ({left,top})=>{
            const details = await getScreenDetails()
            const screen = details.screens.find(s=>s.left===left && s.top===top)
            if (!screen) return false
            try {
                await document.documentElement.requestFullscreen({screen, navigationUI:'hide'})
                return !!document.fullscreenElement
            } catch { return false }
        }""", external)
        for _ in range(15):
            self.page.wait_for_timeout(100)
            current = next((s for s in screens(popup) if s['current']), None)
            if (current and current['left'] == external['left'] and current['top'] == external['top']
                    and any(s['primary'] and s['current'] for s in screens(self.page))):
                self.report('projected' if fullscreen else 'placed')
                return
        if fullscreen:
            popup.evaluate('() => document.fullscreenElement && document.exitFullscreen()')
        self.report('manual')


def run_desktop(link):
    """Run until the private window closes, even if the public window is reopened."""
    from playwright.sync_api import sync_playwright, Error
    from tempfile import TemporaryDirectory
    url = link.rsplit('/',1)[0]+'/'
    executable = os.getenv('CHROMIUM') or shutil.which('chromium') or shutil.which('google-chrome')
    with TemporaryDirectory() as profile, sync_playwright() as pw:
        if not executable and not Path(pw.chromium.executable_path).exists():
            for channel in (['msedge','chrome'] if sys.platform=='win32' else ['chrome']):
                try:
                    context = pw.chromium.launch_persistent_context(profile,channel=channel,headless=False,
                                                                    no_viewport=True)
                    break
                except Error:
                    continue
            else:
                raise RuntimeError('Chromium no está instalado.')
        else:
            context = pw.chromium.launch_persistent_context(profile,executable_path=executable,headless=False,
                                                           no_viewport=True)
        page = context.pages[0] if context.pages else context.new_page()
        # Keep browser confirmation and unsaved-change dialogs interactive.
        def answer(dialog):
            message = '¿Cerrar sin guardar los cambios?' if dialog.type=='beforeunload' else dialog.message
            if confirm(message):
                dialog.accept()
            else:
                dialog.dismiss()
        page.on('dialog', answer)
        session = browser_session(page,url)
        displays = platform_displays()
        if displays:
            try:
                if displays.clone() is not None:
                    context.add_init_script('window.stageMirrored = true')
            except Exception:
                pass  # Unsupported compositor or no active display service.
        projection = Projection(page, session, displays)
        page.goto(link)
        public = None
        try:
            while not page.is_closed():
                page.wait_for_timeout(200)
                if public is not None and (public.is_closed() or public.url != url+'audience.html#live'):
                    projection.close()
                    public = None
                if public is None:
                    public = next((p for p in context.pages if p.url==url+'audience.html#live'
                                   and p.opener()==page), None)
                    if public:
                        try:
                            public.wait_for_load_state('domcontentloaded',timeout=10000)
                            projection.start(public)
                        except Exception as error:
                            print(f'Colocación manual: {error}', file=sys.stderr)
                            projection.close()
                            projection.report('manual')
        except Error:
            if not page.is_closed():
                raise
        finally:
            projection.close()
            context.close()
