"""Smooth STL geometry across connected, shallow dihedrals. Coordinates stay in source units."""
import json
import math
from pathlib import Path
import struct
import numpy as np


def read_stl(path):
    raw = Path(path).read_bytes()
    if len(raw) >= 84 and len(raw) == 84 + 50 * struct.unpack_from('<I', raw, 80)[0]:
        rows = np.frombuffer(raw, dtype='3<f4,(3,3)<f4,<u2', offset=84)
        return rows['f1'].astype(float)
    vertices = [line.split()[1:] for line in raw.decode('ascii').splitlines()
                if line.strip().lower().startswith('vertex ')]
    return np.asarray(vertices, dtype=float).reshape(-1, 3, 3)


def unit(x):
    return x / np.maximum(np.linalg.norm(x, axis=-1, keepdims=True), 1e-30)


def smooth(triangles, angle=45):
    """Return indexed positions, normals and triangles. Never blend across a point contact."""
    if not 0 <= angle <= 180:
        raise ValueError('Angle must be between 0 and 180 degrees')
    t = np.asarray(triangles, dtype=float).reshape(-1, 3, 3)
    if not np.isfinite(t).all():
        raise ValueError('Non-finite STL coordinates')
    cross = np.cross(t[:, 1]-t[:, 0], t[:, 2]-t[:, 0])
    valid = np.linalg.norm(cross, axis=1) > 0
    if not valid.any():
        raise ValueError('STL contains no valid triangles')
    t, normals = t[valid], unit(cross[valid])
    # Exact coordinate welding only for topology. Split sharp fans again for the GPU.
    _, ids = np.unique(t.reshape(-1, 3), axis=0, return_inverse=True)
    ids = ids.reshape(-1)
    corners = np.arange(len(ids))
    nxt = np.roll(corners.reshape(-1, 3), -1, axis=1).ravel()
    lo, hi = np.minimum(ids, ids[nxt]), np.maximum(ids, ids[nxt])
    order = np.lexsort((lo, hi))
    first = np.flatnonzero(np.r_[True, (np.diff(lo[order]) != 0) | (np.diff(hi[order]) != 0)])
    # Only manifold edges with coherent winding can join two smoothing groups.
    pairs = first[np.diff(np.r_[first, len(order)]) == 2]
    a, b = order[pairs], order[pairs+1]
    cosine = (normals[a//3] * normals[b//3]).sum(axis=1)
    join = (ids[a] == ids[nxt[b]]) & (cosine > math.cos(math.radians(angle))) & (angle > 0)
    a, b = a[join], b[join]
    src, dst = np.r_[a, nxt[a]], np.r_[nxt[b], b]
    parent = corners.copy()
    while True:
        u, v = parent[src], parent[dst]
        if np.array_equal(u, v):
            break
        np.minimum.at(parent, np.maximum(u, v), np.minimum(u, v))
        while not np.array_equal(parent, parent[parent]):
            parent = parent[parent]
    roots, index = np.unique(parent, return_inverse=True)
    # Corner angles avoid bias from narrow triangles and arbitrary triangulation density.
    e = unit(np.roll(t, -1, axis=1)-t)
    f = unit(np.roll(t, 1, axis=1)-t)
    weights = np.arccos(np.clip((e*f).sum(axis=2), -1, 1))
    summed = np.zeros((len(roots), 3))
    np.add.at(summed, index, (normals[:, None, :]*weights[:, :, None]).reshape(-1, 3))
    empty = np.linalg.norm(summed, axis=1) < 1e-12
    summed[empty] = normals[roots[empty]//3]
    return t.reshape(-1, 3)[roots], unit(summed), index.reshape(-1, 3)


def convert(source, dest, angle=45):
    """Write a standard GLB with independent POSITION, NORMAL and index buffers."""
    pos, norm, faces = smooth(read_stl(source), angle)
    chunks, views, accessors = [], [], []
    for array, dtype, kind in [(pos, '<f4', 'VEC3'), (norm, '<f4', 'VEC3'),
                               (faces.ravel(), '<u4', 'SCALAR')]:
        values = array.astype(dtype)
        raw = values.tobytes()
        accessor = dict(bufferView=len(views), componentType=5125 if kind == 'SCALAR' else 5126,
                        type=kind, count=len(values))
        if not views:
            accessor.update(min=values.min(axis=0).tolist(), max=values.max(axis=0).tolist())
        views.append(dict(buffer=0, byteOffset=sum(map(len, chunks)), byteLength=len(raw)))
        accessors.append(accessor)
        chunks.append(raw)
    blob = b''.join(chunks)
    description = dict(asset=dict(version='2.0', generator='STAGE AutoSmooth', extras=dict(smoothAngle=angle)),
                       scene=0, scenes=[dict(nodes=[0])], nodes=[dict(mesh=0)],
                       meshes=[dict(primitives=[dict(attributes=dict(POSITION=0, NORMAL=1), indices=2)])],
                       buffers=[dict(byteLength=len(blob))], bufferViews=views, accessors=accessors)
    header = json.dumps(description).encode()
    header += b' ' * (-len(header) % 4)
    with Path(dest).open('xb') as file:
        file.write(struct.pack('<4sIII4s', b'glTF', 2, 28+len(header)+len(blob), len(header), b'JSON'))
        file.write(header)
        file.write(struct.pack('<I4s', len(blob), b'BIN\0'))
        file.write(blob)
