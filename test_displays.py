import os
from pathlib import Path
import shutil
import tempfile
import unittest
from unittest.mock import Mock, patch

from playwright.sync_api import sync_playwright, expect, Error
from stage import ROOT, build
from stage_desktop import Projection, browser_session, screens, target_screens
from stage_displays import Mutter, Windows, MacOS
from stage_player import serve


def gnome_state(extended=False):
    first = ['eDP-1', 'A', 'Laptop', '1']
    second = ['HDMI-1', 'B', 'Projector', '2']
    yes = {'type':'b', 'data':True}
    mode = ['1920x1080@60', 1920, 1080, 60., 1., [1., 1.5], {'is-current':yes}]
    monitors = [[first, [mode], {'is-builtin':yes}], [second, [mode], {}]]
    clone = [[0, 0, 1.5, 0, True, [second, first], {}]]
    split = [[0, 0, 1.5, 0, True, [first], {}], [1280, 0, 1.5, 0, False, [second], {}]]
    return [12 if extended else 11, monitors, split if extended else clone, {'layout-mode':{'data':1}}]


class DisplayTests(unittest.TestCase):
    def test_mutter_temporary_extension_and_restore(self):
        backend = Mutter()
        backend.state = Mock(side_effect=[gnome_state(), gnome_state(True)])
        backend.call = Mock()
        restore = backend.extend(backend.clone())
        restore()
        calls = [c.args for c in backend.call.call_args_list]
        self.assertEqual([c[2:5] for c in calls], [(11,0,2),(11,1,2),(12,0,1),(12,1,1)])
        self.assertEqual(calls[1][5:12], (0,0,1.5,0,'true',1,'eDP-1'))
        self.assertEqual(calls[1][14:21], (1280,0,1.5,0,'false',1,'HDMI-1'))
        self.assertEqual(calls[3][10:15], (2,'HDMI-1','1920x1080@60',0,'eDP-1'))

    def test_mutter_does_not_replace_manual_changes(self):
        backend = Mutter()
        changed = gnome_state(True)
        changed[2][1][0] = -1280
        backend.state = Mock(side_effect=[gnome_state(),changed,changed])
        backend.apply = Mock()
        restore = backend.extend(backend.clone())
        restore()
        backend.apply.assert_called_once()
        self.assertIsNone(backend.clone())

    def test_windows_and_mac_topology_switches(self):
        windows = Windows.__new__(Windows)
        windows.topology = Mock(side_effect=[(2,2),(2,2),(2,4)])
        windows.apply = Mock()
        restore = windows.extend(windows.clone())
        restore()
        self.assertEqual([call.args for call in windows.apply.call_args_list], [(4,), (2,)])
        mac = MacOS.__new__(MacOS)
        mac.displays = Mock(return_value=[1, 7])
        mac.api = Mock()
        mac.api.CGDisplayMirrorsDisplay.side_effect = [0,1,0,1,0,0]
        mac.mirror = Mock()
        restore = mac.extend(mac.clone())
        restore()
        self.assertEqual([call.args for call in mac.mirror.call_args_list], [(7,0), (7,1)])

    def test_avoid_overlap_and_prefer_external(self):
        primary = dict(primary=True, left=0, top=0, width=1280, height=800, internal=True)
        other = dict(primary=False, left=-1920, top=0, width=1920, height=1080, internal=False)
        self.assertIsNone(target_screens([primary,dict(other,left=0)]))
        self.assertEqual(target_screens([other,primary]),(primary,other))

    def test_declined_extension(self):
        display = Mock()
        controller = Projection(Mock(), None, display, ask=lambda _:False)
        with patch('stage_desktop.screens',return_value=[]):
            controller.start(Mock())
        display.extend.assert_not_called()

    def test_virtual_projector(self):
        # Exercise the actual Chromium window API without touching the host displays.
        with tempfile.TemporaryDirectory() as tmp:
            out=Path(tmp)/'bundle'
            build(ROOT/'starter',out)
            with serve(out) as url, sync_playwright() as pw:
                context=pw.chromium.launch_persistent_context(str(Path(tmp)/'profile'),
                    executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'),
                    headless=True, no_viewport=True, args=['--screen-info={1440x900}'])
                try:
                    page=context.pages[0]
                    session=browser_session(page,url)
                    page.goto(url+'studio.html')
                    expect(page.locator('#object')).to_be_visible()
                    page.click('#present')
                    with page.expect_popup() as popup:
                        page.click('#presentDual')
                    public=popup.value
                    public.wait_for_load_state('domcontentloaded')
                    notes=page.locator('#speakerNotes p')
                    expect(notes).to_be_hidden()
                    def extend(token):
                        try:
                            info=session.send('Emulation.addScreen',dict(left=1440,top=0,width=1280,height=720))
                        except Error as error:
                            if 'wasn\'t found' in str(error):
                                self.skipTest('Chromium does not support virtual monitors')
                            raise
                        return lambda:session.send('Emulation.removeScreen',{'screenId':info['screenInfo']['id']})
                    display=Mock()
                    display.extend.side_effect=extend
                    controller=Projection(page,session,display,ask=lambda _:True)
                    controller.start(public)
                    expect(notes).to_be_visible()
                    self.assertTrue(public.evaluate('!!document.fullscreenElement'))
                    self.assertTrue(any(s['current'] and s['primary'] for s in screens(page)))
                    self.assertTrue(any(s['current'] and s['left']==1440 for s in screens(public)))
                    self.assertTrue(public.evaluate("points.every(p=>!('notes' in p))"))
                    public.close()
                    controller.close()
                    expect(notes).to_be_hidden()
                    self.assertEqual(len(screens(page)),1)
                finally:
                    context.close()
