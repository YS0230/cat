"""Minimal GLB writer: quantised skinned LOD meshes, translation-only joints, metadata in scene extras."""
import json
import struct
import numpy as np

FLOAT, I16, U16, I8, U8 = 5126, 5122, 5123, 5120, 5121


def write(path, bones, lods, meta, quant=True):
    """bones: [(name, parent, world_pos)]. lods: dicts with p,n,uv,j,w,aux,idx."""
    blob, views, acc = bytearray(), [], []

    def add(a, ct, ty, norm=False, target=34962, mm=False):
        # glTF needs every vertex attribute aligned to 4 bytes.
        while len(blob) % 4:
            blob.append(0)
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': a.nbytes, **({'target': target} if target else {})})
        d = {'bufferView': len(views) - 1, 'componentType': ct, 'count': len(a), 'type': ty}
        if target == 34962 and a.ndim > 1:
            views[-1]['byteStride'] = a.strides[0]
        if norm:
            d['normalized'] = True
        if mm:
            d['min'], d['max'] = a[:, :3].min(0).tolist(), a[:, :3].max(0).tolist()
        blob.extend(a.tobytes())
        acc.append(d)
        return len(acc) - 1

    meshes = []
    for i, m in enumerate(lods):
        at = {}
        if quant:
            q = np.zeros((len(m['p']), 4), np.int16)
            q[:, :3] = np.round(np.clip(m['p'], -1, 1) * 32767)
            at['POSITION'] = add(q, I16, 'VEC3', True, mm=True)
        else:
            at['POSITION'] = add(m['p'].astype(np.float32), FLOAT, 'VEC3', mm=True)
        n = np.zeros((len(m['n']), 4), np.int8)
        n[:, :3] = np.round(np.clip(m['n'], -1, 1) * 127)
        at['NORMAL'] = add(n, I8, 'VEC3', True)
        at['TEXCOORD_0'] = add(np.round(np.clip(m['uv'], 0, 1) * 65535).astype(np.uint16), U16, 'VEC2', True)
        at['JOINTS_0'] = add(m['j'].astype(np.uint8), U8, 'VEC4')
        at['WEIGHTS_0'] = add(m['w'].astype(np.uint8), U8, 'VEC4', True)
        at['_AUX'] = add(m['aux'].astype(np.uint8), U8, 'VEC4')
        ix = add(m['idx'].astype(np.uint16).reshape(-1), U16, 'SCALAR', target=34963)
        meshes.append({'name': f'LOD{i}', 'primitives': [{'attributes': at, 'indices': ix}]})

    index = {b[0]: i for i, b in enumerate(bones)}
    nodes = []
    for name, parent, pos in bones:
        base = np.zeros(3) if parent is None else np.array(bones[index[parent]][2])
        nodes.append({'name': name, 'translation': [round(float(v), 5) for v in np.array(pos) - base]})
        if parent is not None:
            nodes[index[parent]].setdefault('children', []).append(index[name])
    ibm = np.tile(np.eye(4, dtype=np.float32), (len(bones), 1, 1))
    ibm[:, 3, :3] = -np.array([b[2] for b in bones], np.float32)
    ib = add(ibm.reshape(len(bones), 16), FLOAT, 'MAT4', target=None)
    first = len(nodes)
    for i in range(len(meshes)):
        nodes.append({'name': f'LOD{i}', 'mesh': i, 'skin': 0})
    doc = {
        'asset': {'version': '2.0', 'generator': 'cat-act-normal tools/characters'},
        'scene': 0, 'scenes': [{'nodes': [0] + list(range(first, len(nodes))), 'extras': meta}],
        'nodes': nodes, 'meshes': meshes,
        'skins': [{'joints': list(range(len(bones))), 'inverseBindMatrices': ib, 'skeleton': 0}],
        'accessors': acc, 'bufferViews': views,
    }
    if quant:
        doc['extensionsUsed'] = doc['extensionsRequired'] = ['KHR_mesh_quantization']
    while len(blob) % 4:
        blob.append(0)
    doc['buffers'] = [{'byteLength': len(blob)}]
    js = json.dumps(doc, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
        f.write(struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))
