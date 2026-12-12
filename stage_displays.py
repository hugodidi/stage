"""Temporary clone-to-extended display layouts for a two-monitor presentation."""
from __future__ import annotations

import ctypes as ct
import json
import shutil
import subprocess
import sys


class Mutter:
    """GNOME DisplayConfig on Wayland or Xorg. Only apply temporary layouts."""
    service = 'org.gnome.Mutter.DisplayConfig'

    def call(self, method, *args):
        command = ['busctl', '--user', '--json=short', 'call', self.service,
                   '/org/gnome/Mutter/DisplayConfig', self.service, method, *map(str, args)]
        result = subprocess.run(command, capture_output=True, check=True, text=True, timeout=6)
        if result.stdout.strip():
            return json.loads(result.stdout)['data']

    def state(self):
        return self.call('GetCurrentState')

    @staticmethod
    def layout(state):
        _, monitors, logical, properties = state
        modes = {}
        for spec, available, flags in monitors:
            for mode in available:
                if mode[-1].get('is-current', {}).get('data'):
                    modes[spec[0]] = (mode, flags)
        config = []
        for x, y, scale, transform, primary, specs, _ in logical:
            outputs = []
            for spec in specs:
                mode, flags = modes[spec[0]]
                underscan = flags.get('is-underscanning', {}).get('data', False)
                outputs.append((spec[0], mode[0], underscan))
            config.append((x, y, scale, transform, primary, outputs))
        return config, modes, properties.get('layout-mode', {}).get('data', 1)

    def clone(self):
        state = self.state()
        config, modes, layout_mode = self.layout(state)
        if len(config) != 1 or len(config[0][-1]) != 2:
            return None
        _, _, scale, rotation, _, outputs = config[0]
        # Keep the built-in panel primary, retaining the active mode on both displays.
        first, second = sorted(outputs, key=lambda o: not modes[o[0]][1].get('is-builtin', {}).get('data'))
        mode = modes[first[0]][0]
        width = mode[2 if rotation in (1, 3, 5, 7) else 1]
        offset = round(width/scale) if layout_mode == 1 else width
        extended = [(0, 0, scale, rotation, True, [first]),
                    (offset, 0, scale, rotation, False, [second])]
        return state[0], config, extended

    def apply(self, serial, layout):
        # ApplyMonitorsConfig takes logical monitors with a list of (connector, mode, properties).
        values = [len(layout)]
        for x, y, scale, rotation, primary, outputs in layout:
            values.extend([x, y, scale, rotation, str(primary).lower(), len(outputs)])
            for name, mode, underscan in outputs:
                values.extend([name, mode])
                values.extend([1, 'underscanning', 'b', 'true'] if underscan else [0])
        values.append(0)
        for method in (0, 1):  # Verify, then apply temporarily. Never persist in monitors.xml.
            self.call('ApplyMonitorsConfig', 'uua(iiduba(ssa{sv}))a{sv}', serial, method, *values)

    def extend(self, token):
        serial, original, extended = token
        self.apply(serial, extended)
        def restore():
            state = self.state()
            if self.layout(state)[0] == extended:
                self.apply(state[0], original)
        return restore


class Windows:
    """Use the Windows display configuration database for clone and extend."""
    def __init__(self):
        self.api = ct.windll.user32

    def topology(self):
        # QDC_DATABASE_CURRENT returns a topology ID for the connected displays.
        paths, modes, topology = ct.c_uint(), ct.c_uint(), ct.c_uint()
        result = self.api.GetDisplayConfigBufferSizes(4, ct.byref(paths), ct.byref(modes))
        if result:
            raise OSError(result)
        path_data = ct.create_string_buffer(72 * paths.value)
        mode_data = ct.create_string_buffer(64 * modes.value)
        result = self.api.QueryDisplayConfig(4, ct.byref(paths), path_data, ct.byref(modes),
                                              mode_data, ct.byref(topology))
        if result:
            raise OSError(result)
        return paths.value, topology.value

    def clone(self):
        return True if self.topology() == (2, 2) else None

    def apply(self, topology):
        result = self.api.SetDisplayConfig(0, None, 0, None, 0x80 | topology)
        if result:
            raise OSError(result)

    def extend(self, token):
        if not self.clone():
            raise RuntimeError('La configuración de pantallas ha cambiado.')
        self.apply(4)
        def restore():
            if self.topology() == (2, 4):
                self.apply(2)
        return restore


class MacOS:
    def __init__(self):
        self.api = ct.CDLL('/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics')
        self.api.CGDisplayMirrorsDisplay.restype = ct.c_uint32

    def displays(self):
        ids, count = (ct.c_uint32 * 3)(), ct.c_uint32()
        if self.api.CGGetOnlineDisplayList(3, ids, ct.byref(count)):
            raise RuntimeError('No se pudieron consultar las pantallas.')
        return ids[:count.value]

    def clone(self):
        ids = self.displays()
        if len(ids) == 2:
            for target in ids:
                source = self.api.CGDisplayMirrorsDisplay(ct.c_uint32(target))
                if source in ids and source != target:
                    return target, source

    def mirror(self, target, source):
        config = ct.c_void_p()
        if self.api.CGBeginDisplayConfiguration(ct.byref(config)):
            raise RuntimeError('No se pudo preparar la pantalla.')
        if self.api.CGConfigureDisplayMirrorOfDisplay(config, ct.c_uint32(target), ct.c_uint32(source)):
            self.api.CGCancelDisplayConfiguration(config)
            raise RuntimeError('No se pudo ajustar la duplicación.')
        if self.api.CGCompleteDisplayConfiguration(config, 0):  # kCGConfigureForAppOnly
            raise RuntimeError('No se pudo aplicar la configuración.')

    def extend(self, token):
        if self.clone() != token:
            raise RuntimeError('La configuración de pantallas ha cambiado.')
        self.mirror(token[0], 0)
        def restore():
            if set(self.displays()) == set(token) and not self.clone():
                self.mirror(*token)
        return restore


def platform_displays():
    if sys.platform == 'win32':
        return Windows()
    if sys.platform == 'darwin':
        return MacOS()
    if sys.platform == 'linux' and shutil.which('busctl'):
        return Mutter()
