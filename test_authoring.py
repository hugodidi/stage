import json
import os
from pathlib import Path
import shutil
import tempfile
import unittest
from zipfile import ZipFile

import numpy as np
from playwright.sync_api import sync_playwright, expect
from autosmooth import smooth
from stage import ROOT, build
from stage_player import extract, pack, serve


class SurfaceTests(unittest.TestCase):
    def test_creases_and_point_contacts(self):
        a, b = [0, 0, 0], [1, 0, 0]
        tri = [[a, b, [0, 1, 0]], [b, a, [0, -1, 0.4]], [a, [-1, 0, 0], [0, -2, 0]]]
        vertices, normals, faces = smooth(tri, 45)
        self.assertEqual(len(vertices), 7)
        self.assertEqual(faces[0, 0], faces[1, 1])
        self.assertNotEqual(faces[0, 0], faces[2, 0])
        np.testing.assert_allclose(vertices[faces], tri)
        np.testing.assert_allclose(np.linalg.norm(normals, axis=1), 1)
        self.assertEqual(len(smooth(tri, 10)[0]), 9)
        self.assertEqual(len(smooth(tri + [[a, b, [0, 0, 1]]])[0]), 12)

    def test_invalid_archive(self):
        with tempfile.TemporaryDirectory() as tmp:
            archive = Path(tmp) / 'fake.stg'
            with ZipFile(archive, 'w') as f:
                f.writestr('player/../outside.txt', 'x')
            with self.assertRaises(ValueError):
                extract(archive, Path(tmp) / 'unpacked', 'player')
            self.assertFalse((Path(tmp) / 'outside.txt').exists())

    def test_package_edit_and_mesh(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source, bundle = root / 'source', root / 'build'
            shutil.copytree(ROOT / 'starter', source)
            (source / 'assets').mkdir()
            stl = source / 'assets' / 'plane.STL'
            stl.write_text('solid example\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\n'
                           'vertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid example')
            build(source, bundle)
            archive = root / 'presentation.stg'
            pack(source, bundle, archive)
            extract(archive, root / 'copy', 'source')
            self.assertEqual((root / 'copy/assets/plane.STL').read_bytes(), stl.read_bytes())
            self.assertFalse((root / 'copy/assets/plane.STL.glb').exists())
            extract(archive, root / 'live', 'player')
            with serve(root / 'live') as url, sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'))
                page = browser.new_page()
                page.goto(url + 'studio.html')
                handle = page.locator('[data-id="Título"]')
                expect(handle).to_be_visible()
                box = handle.bounding_box()
                page.mouse.move(box['x']+16, box['y']+16)
                page.mouse.down()
                page.mouse.move(box['x']+46, box['y']+26, steps=5)
                page.mouse.up()
                dx = int(page.input_value('#dx'))
                self.assertGreater(dx, 30)
                page.keyboard.press('Shift+ArrowLeft')
                self.assertEqual(int(page.input_value('#dx')), dx-10)
                page.keyboard.press('Control+z')
                expect(page.locator('#dx')).to_have_value(str(dx))
                page.keyboard.press('Control+z')
                expect(page.locator('#dx')).to_have_value('0')
                page.keyboard.press('Control+Shift+z')
                expect(page.locator('#dx')).to_have_value(str(dx))
                page.fill('#copy', 'Hola')
                expect(page.locator('#redo')).to_be_disabled()
                expect(page.frame_locator('iframe').locator('h1')).to_have_text('Hola')
                page.select_option('#object', value='Figura')
                expect(page.locator('#surface')).to_be_hidden()
                page.fill('#yaw','57')
                page.fill('#size','115')
                self.assertEqual(page.evaluate('points[0].layers.Figura.yaw'), 57)
                self.assertEqual(page.evaluate('points[0].layers.Figura.scale'), 1.15)
                frame = page.frames[1]
                result = frame.evaluate("""async () => {
                    const mesh = await StageMesh.fromSTL('assets/plane.STL')
                    return [mesh.positions.length, mesh.normals[2], mesh.indices.length]
                }""")
                self.assertEqual(result, [9,1,3])
                # Compare the live JS recomputation against the Python compiler.
                tri = [[[0,0,0],[1,0,0],[0,1,0]], [[1,0,0],[0,0,0],[0,-1,.4]],
                       [[0,0,0],[-1,0,0],[0,-2,0]]]
                actual = frame.evaluate("""tri => {
                    const positions = new Float32Array(tri.flat(2))
                    const indices = Uint32Array.from({length:positions.length/3}, (_,i)=>i)
                    const surface = StageMesh.surface({positions,indices})
                    return [45,0,10,180].map(angle=>Array.from(surface(angle).normals))
                }""", tri)
                for angle, result in zip([45,0,10,180], actual):
                    _, normals, faces = smooth(tri, angle)
                    np.testing.assert_allclose(result, normals[faces].ravel(), atol=1e-6)
                browser.close()

    def test_text_tools_and_history(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            bundle = root / 'build'
            build(ROOT / 'starter', bundle)
            with serve(bundle) as url, sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'))
                page = browser.new_page()
                page.goto(url + 'studio.html')
                editor = page.locator('#inlineEdit')
                frame = page.frame_locator('iframe')
                rows = frame.locator('[data-stage-text] > div > div')
                expect(editor).to_be_hidden()
                page.locator('[data-id="Título"]').dblclick()
                expect(editor).to_be_focused()
                editor.fill('Edición')
                editor.press('Escape')
                expect(editor).to_be_hidden()
                expect(frame.locator('h1')).to_have_text('Edición')
                page.click('#addText')
                editor.fill('# Uno\n## Dos\n**Tres** <img>')
                editor.press('Escape')
                expect(rows).to_have_text(['Uno', 'Dos', 'Tres <img>'])
                expect(rows.last.locator('img')).to_have_count(0)
                page.click('#styles summary')
                page.fill('#globalFormat [data-style=size]', '84')
                expect(rows.first).to_have_css('font-size', '84px')
                page.click('#styles summary')
                page.fill('#width', '610')
                page.fill('#height', '320')
                expect(frame.locator('[data-stage-text] > div')).to_have_css('width', '610px')
                grip = page.locator('#handles .chosen span').bounding_box()
                page.mouse.move(grip['x']+5, grip['y']+5)
                page.mouse.down()
                page.mouse.move(grip['x']+35, grip['y']+25, steps=4)
                page.mouse.up()
                self.assertGreater(int(page.input_value('#width')), 610)
                page.keyboard.press('Control+z')
                expect(page.locator('#width')).to_have_value('610')
                page.click('#addFree')
                editor.fill('# Literal')
                editor.press('Escape')
                page.fill('#localFormat [data-style=font]', 'monospace')
                page.fill('#localFormat [data-style=size]', '52')
                expect(rows.last).to_have_text('# Literal')
                expect(rows.last).to_have_css('font-size', '52px')
                page.click('#removeText')
                expect(rows).to_have_count(3)
                page.select_option('#point', index=1)
                expect(rows).to_have_count(0)
                page.keyboard.press('Control+z')
                expect(rows).to_have_count(4)
                page.keyboard.press('Control+Shift+z')
                expect(rows).to_have_count(3)
                page.click('#undo')
                expect(rows).to_have_count(4)
                page.click('[popovertarget="exports"]')
                with page.expect_download() as save:
                    page.click('#save')
                data = json.loads(save.value.path().read_text())
                self.assertEqual(data['textStyles']['title']['size'], 84)
                boxes = data['points'][0]['textBoxes']
                self.assertEqual(boxes[0]['h'], 320)
                self.assertEqual(boxes[1]['free']['font'], 'monospace')
                browser.close()

    def test_surface_controls(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            bundle = root / 'build'
            shutil.copytree(ROOT / 'starter', root / 'source')
            (root / 'source/scene.js').write_text("""
                function createScene(root,points,layers) {
                  return {draw() {
                    const edit = layers.model('Fold',900,500,700,400,{smoothAngle:38})
                    root.textContent = edit.smoothAngle + '°'
                  }}
                }
            """)
            build(root / 'source', bundle)
            with serve(bundle) as url, sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'))
                page = browser.new_page()
                page.goto(url + 'studio.html')
                scene = page.frame_locator('iframe').locator('#screen')
                expect(scene).to_have_text('38°')
                page.fill('#smoothAngle', '74')
                expect(scene).to_have_text('74°')
                page.click('#smoothEnabled')
                expect(scene).to_have_text('0°')
                expect(page.locator('#smoothAngle')).to_be_disabled()
                page.click('#undo')
                expect(scene).to_have_text('74°')
                page.click('#resetSmooth')
                expect(scene).to_have_text('38°')
                page.keyboard.press('Control+z')
                expect(scene).to_have_text('74°')
                page.select_option('#point', index=1)
                expect(scene).to_have_text('38°')
                browser.close()

    def test_workshop_files_and_figures(self):
        from stage_player import Workshop
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            bundle, source = root / 'build', root / 'source'
            shutil.copytree(ROOT / 'starter', source)
            (source/'deck.json').write_text(json.dumps({'version':1, 'points':[
                {'title':'Prueba', 'notes':'solo para el ponente', 'holdMs':250}]}))
            build(source, bundle)
            archive = root / 'original.stg'
            pack(source, bundle, archive)
            workshop = Workshop(root, archive)
            with serve(bundle, workshop) as url, sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'))
                page = browser.new_page()
                errors = []
                page.on('pageerror', lambda error: errors.append(str(error)))
                page.goto(url + 'studio.html')
                expect(page.locator('#filename')).to_have_text('original.stg')
                expect(page.locator('#handles div').first).to_be_visible()
                page.click('[popovertarget=shapes]')
                page.click('#shapes [data-shape=rect]')
                expect(page.locator('#shapeType')).to_have_value('rect')
                page.fill('#copy', 'Figura')
                page.fill('#strokeWidth', '8')
                page.fill('#angle', '17')
                page.select_option('#dash', 'dashed')
                page.select_option('#shapeType', 'diamond')
                page.uncheck('#hasFill')
                page.keyboard.press('Control+z')
                expect(page.locator('#hasFill')).to_be_checked()
                page.click('.toolbar > [data-shape=line]')
                expect(page.locator('#shapeType')).to_have_value('line')
                page.select_option('#shapeType', 'arrow')
                expect(page.frame_locator('iframe').locator('[data-stage-text] canvas')).to_have_count(2)
                with page.expect_download(timeout=60000) as saving:
                    page.keyboard.press('Control+s')
                saved = root / 'saved.stg'
                saving.value.save_as(saved)
                with ZipFile(saved) as z:
                    boxes = json.loads(z.read('source/deck.json'))['points'][0]['textBoxes']
                    self.assertEqual([box['shape'] for box in boxes], ['diamond', 'arrow'])
                    self.assertEqual(boxes[0]['strokeWidth'], 8)
                    self.assertNotIn(b'solo para el ponente', z.read('player/public.js'))
                page.on('dialog', lambda dialog: dialog.accept())
                page.set_input_files('#file', saved)
                expect(page.locator('#filename')).to_have_text('saved.stg', timeout=15000)
                expect(page.frame_locator('iframe').locator('[data-stage-text] canvas')).to_have_count(2)
                for kind in (['pdf','mp4'] if shutil.which('ffmpeg') else ['pdf']):
                    page.click('[popovertarget=exports]')
                    with page.expect_download(timeout=60000) as saving:
                        page.click('[data-kind='+kind+']')
                    header = saving.value.path().read_bytes()[:12]
                    self.assertIn(b'%PDF' if kind == 'pdf' else b'ftyp', header)
                with ZipFile(archive) as z:
                    self.assertNotIn(b'textBoxes', z.read('source/deck.json'))
                self.assertEqual(errors, [])
                browser.close()
