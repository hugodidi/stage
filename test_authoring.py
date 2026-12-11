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
                page.mouse.move(box['x']+46, box['y']+26)
                page.mouse.up()
                dx = int(page.input_value('#dx'))
                self.assertGreater(dx, 30)
                page.keyboard.press('Shift+ArrowLeft')
                self.assertEqual(int(page.input_value('#dx')), dx-10)
                page.fill('#copy', 'Hola')
                expect(page.frame_locator('iframe').locator('h1')).to_have_text('Hola')
                page.select_option('#object', value='Figura')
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
                browser.close()
