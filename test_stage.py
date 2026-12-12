import json
import os
import subprocess
import shutil
import tempfile
import unittest
from pathlib import Path

from playwright.sync_api import sync_playwright, expect
from stage import ROOT, build, read_project, serve


class StageTest(unittest.TestCase):
    def test_browser_executable(self):
        from types import SimpleNamespace
        from unittest.mock import patch
        import stage
        installed = {'chromium': None, 'google-chrome': '/opt/chrome'}
        missing = SimpleNamespace(chromium=SimpleNamespace(executable_path='/missing/playwright/chrome'))
        with tempfile.NamedTemporaryFile() as bundled, \
                patch.object(stage.shutil, 'which', side_effect=installed.get):
            present = SimpleNamespace(chromium=SimpleNamespace(executable_path=bundled.name))
            with patch.dict(os.environ, {'CHROMIUM': '/custom/chromium'}):
                self.assertEqual(stage.browser_executable(missing), '/custom/chromium')
            with patch.dict(os.environ, {}, clear=True):
                # Playwright's own build still wins when it is installed.
                self.assertIsNone(stage.browser_executable(present))
                self.assertEqual(stage.browser_executable(missing), '/opt/chrome')
                installed['chromium'] = '/usr/bin/chromium'
                self.assertEqual(stage.browser_executable(missing), '/usr/bin/chromium')

    def test_invalid_project(self):
        with tempfile.TemporaryDirectory() as tmp:
            project = Path(tmp)
            (project / 'deck.json').write_text('{"version":1,"points":[]}')
            with self.assertRaises(ValueError):
                read_project(project)

    def test_bad_timing(self):
        with tempfile.TemporaryDirectory() as tmp:
            project = Path(tmp)
            for timing in ({"durationMs":0}, {"holdMs":-1}, {"ease":"typo"}, {"holdMs":True}):
                manifest = {"version":1,"points":[{"title":"A", **timing}]}
                (project / "deck.json").write_text(json.dumps(manifest))
                with self.assertRaises(ValueError):
                    read_project(project)

    @unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"), "FFmpeg needed")
    def test_movie_and_studio(self):
        with tempfile.TemporaryDirectory() as tmp:
            project, out = Path(tmp) / 'source', Path(tmp) / 'bundle'
            shutil.copytree(ROOT / 'starter', project)
            points = [{"title":"Alpha","holdMs":250,"notes":"private"},
                      {"title":"Beta","holdMs":250,"durationMs":500,"ease":"cinematic"}]
            (project / 'deck.json').write_text(json.dumps({"version":1,"points":points}))
            build(project, out, movie=True, review=True)
            self.assertTrue((out / 'review' / '001.jpg').exists())
            result = subprocess.check_output(["ffprobe","-v","error","-show_entries",
                                              "stream=nb_frames","-of","csv=p=0",out / "film.mp4"])
            self.assertEqual(int(result.split(b',')[0]), 24)
            self.assertTrue((out / 'storyboard.jpg').exists())
            with serve(out) as url, sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or shutil.which("chromium"))
                page = browser.new_page()
                page.goto(url + 'studio.html')
                expect(page.locator('#title')).to_have_value('Alpha')
                values = page.evaluate("""() => {
                    const seq = Motion.timeline(points)
                    return [seq.at(0), seq.at(250), seq.at(500), seq.at(750), seq.at(999),
                            Motion.between(points,1,0,125), Motion.phase(.5,0,1)]
                }""")
                self.assertEqual(values, [0,0,.5,1,1,.896484375,.5])
                page.select_option('#point', index=1)
                page.fill('#title','Gamma')
                page.fill('#durationMs','1000')
                expect(page.frame_locator('iframe').locator('h1')).to_have_text('Gamma')
                page.locator('#scrub').fill('750')
                expect(page.frame_locator('iframe').locator('#screen')).to_have_attribute('data-position','0.5')
                page.click('[popovertarget="exports"]')
                with page.expect_download() as save:
                    page.click('#save')
                saved = json.loads(save.value.path().read_text())
                self.assertEqual(saved["points"][0],points[0])
                self.assertEqual(saved["points"][1],dict(points[1],title='Gamma',durationMs=1000))
                browser.close()

    def test_presentation(self):
        with tempfile.TemporaryDirectory() as tmp:
            project = Path(tmp) / 'source'
            out = Path(tmp) / 'output'
            shutil.copytree(ROOT / 'starter', project)
            build(project, out)
            self.assertTrue((out / 'slides.pdf').read_bytes().startswith(b'%PDF'))
            self.assertNotIn('notes', (out / 'public.js').read_text())
            with serve(out) as url, sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'))
                context = browser.new_context()
                errors = []
                context.on('weberror', lambda error: errors.append(str(error)))
                context.route('**/*', lambda route: route.continue_()
                              if route.request.url.startswith(url) else route.abort())
                page = context.new_page()
                page.goto(url)
                expect(page.frame_locator('iframe').locator('h1')).to_have_text('Órbita')
                with page.expect_popup() as popup:
                    page.click('#open')
                public = popup.value
                expect(public.locator('h1')).to_have_text('Órbita')
                expect(page.locator('iframe')).to_be_hidden()
                original = public.screenshot()
                public.keyboard.press('PageDown')
                expect(page.locator('h2')).to_have_text('Volumen')
                expect(public.locator('#screen')).to_have_attribute('data-position', '1')
                self.assertNotEqual(original, public.screenshot())
                page.keyboard.press('ArrowLeft')
                expect(public.locator('#screen')).to_have_attribute('data-position', '0')
                self.assertEqual(original, public.screenshot())
                page.keyboard.press('b')
                expect(public.locator('#screen')).to_be_hidden()
                page.keyboard.press('b')
                expect(public.locator('#screen')).to_be_visible()
                page.locator('footer button').last.click()
                expect(public.locator('h1')).to_have_text('Torsión')
                public.close()
                expect(page.frame_locator('iframe').locator('h1')).to_have_text('Torsión')
                self.assertEqual(errors, [])
                browser.close()

    def test_presenter_modes_from_editor(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / 'bundle'
            build(ROOT / 'starter', out)
            with serve(out) as url, sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'))
                page = browser.new_page()
                errors = []
                page.context.on('weberror', lambda error: errors.append(str(error)))
                page.goto(url + 'studio.html')
                expect(page.locator('#object')).to_be_visible()
                expect(page.locator('#speakerNotes')).to_be_hidden()
                page.select_option('#point', index=1)
                page.fill('#title', 'Cambio pendiente')
                page.fill('#notes', 'Solo para el ponente')
                page.click('#present')
                with page.expect_popup() as popup:
                    page.click('#presentDual')
                public = popup.value
                expect(public.locator('h1')).to_have_text('Cambio pendiente')
                self.assertTrue(public.evaluate("points.every(p=>!('notes' in p))"))
                expect(page.locator('#speakerNotes p')).to_have_text('Solo para el ponente')
                expect(page.locator('#speakerNotes h3')).to_have_text('Torsión')
                expect(page.locator('#counter')).to_have_text('2 / 3')
                public.keyboard.press('ArrowRight')
                expect(page.locator('#counter')).to_have_text('3 / 3')
                expect(public.locator('#screen')).to_have_attribute('data-position', '2')
                page.keyboard.press('b')
                expect(public.locator('#screen')).to_be_hidden()
                page.keyboard.press('b')
                expect(public.locator('#screen')).to_be_visible()
                page.click('#single')
                page.wait_for_function('document.fullscreenElement === document.querySelector("iframe")')
                self.assertTrue(public.is_closed())
                page.keyboard.press('ArrowLeft')
                expect(page.frame_locator('iframe').locator('h1')).to_have_text('Cambio pendiente')
                with page.expect_popup() as popup:
                    page.keyboard.press('2')
                public = popup.value
                expect(public.locator('h1')).to_have_text('Cambio pendiente')
                expect(page.locator('#speakerNotes p')).to_have_text('Solo para el ponente')
                public.close()
                expect(page.locator('#onAir')).to_have_text('Ensayo privado')
                page.click('#finish')
                expect(page.locator('#speakerNotes')).to_be_hidden()
                expect(page.locator('#notes')).to_have_value('Solo para el ponente')
                page.click('#present')
                page.click('#presentSingle')
                page.wait_for_function('document.fullscreenElement === document.querySelector("iframe")')
                page.evaluate('document.exitFullscreen()')
                expect(page.locator('#title')).to_have_value('Cambio pendiente')
                expect(page.locator('#undo')).to_be_enabled()
                self.assertEqual(errors, [])
                browser.close()
