"""Prepare the game's character meshes in their idle pose for the web preview."""

from collections import defaultdict
import json
import re
from struct import pack
from xml.etree import ElementTree


NUMBER = re.compile(r"-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?")
FRAME = re.compile(r"\bFrame\s+([\w.-]+)\s*\{\s*FrameTransformMatrix\s*\{([^}]+)\}|[{}]")
IDENTITY = (1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)
BODIES = {"female": "Kate", "male": "Bob"}
MASK_PARTS = ("Head", "Chest Waist", "Belt Crotch", "LeftArm", "LeftHand", "RightArm",
              "RightHand", "LeftLeg", "LeftFoot", "RightLeg", "RightFoot", "Dress",
              "Chest", "Waist", "Belt", "Crotch")


def numbers(source):
    return [float(value) for value in NUMBER.findall(source)]


def read_mesh(path):
    source = path.read_text(encoding="utf-8-sig")
    if not source.startswith("xof 0303txt"):
        raise ValueError(f"Expected a text DirectX mesh in {path}")
    return source


def multiply(a, b):
    return [sum(a[row + k] * b[k * 4 + col] for k in range(4))
            for row in range(0, 16, 4) for col in range(4)]


def transform(vector, matrix, point):
    x, y, z = vector
    return [x * matrix[i] + y * matrix[i + 4] + z * matrix[i + 8] + point * matrix[i + 12]
            for i in range(3)]


def world_frames(source, animation=None):
    frames = {}
    parents = []
    for token in FRAME.finditer(source):
        if name := token[1]:
            local = animation.get(name) if animation else None
            matrix = multiply(local or numbers(token[2]), parents[-1]) if parents else IDENTITY
            frames[name] = matrix
            parents.append(matrix)
        elif token[0] == "{":
            parents.append(parents[-1] if parents else IDENTITY)
        else:
            parents.pop()
    return frames


def idle_pose(source):
    local = {}
    for node in re.finditer(r"\bAnimation\s*\{\s*\{\s*(\w+)\s*\}((?:\s*AnimationKey\s+\w+\s*\{[^}]+\})+)", source):
        keys = {int(key[0]): key[4:4 + int(key[3])] for key in
                (numbers(block) for block in re.findall(r"\bAnimationKey\s+\w+\s*\{([^}]+)\}", node[2]))}
        w, x, y, z = keys[0]
        sx, sy, sz = keys[1]
        tx, ty, tz = keys[2]
        local[node[1]] = [
            sx * (1 - 2 * (y*y + z*z)), sx * 2 * (x*y - w*z), sx * 2 * (x*z + w*y), 0,
            sy * 2 * (x*y + w*z), sy * (1 - 2 * (x*x + z*z)), sy * 2 * (y*z - w*x), 0,
            sz * 2 * (x*z - w*y), sz * 2 * (y*z + w*x), sz * (1 - 2 * (x*x + y*y)), 0,
            tx, ty, tz, 1,
        ]
    assert "Bip01_Head" in local
    return world_frames(source, local)


def rows(values, width):
    return list(zip(*(values[index::width] for index in range(width)), strict=True))


def mesh_data(source, pose, bone):
    mesh = re.search(r"\bMesh\s+\w+\s*\{([^{}]+)", source)
    values = numbers(mesh[1])
    source = source[mesh.start():]
    count = int(values[0])
    vertices = rows(values[1:1 + 3*count], 3)
    faces = rows(values[2 + 3*count:], 4)
    assert all(face[0] == 3 for face in faces)
    indices = [int(index) for face in faces for index in face[1:]]

    normal_block = numbers(re.search(r"\bMeshNormals\s*\{([^{}]+)", source)[1])
    normals = rows(normal_block[1:1 + 3*count], 3)
    uv_block = numbers(re.search(r"\bMeshTextureCoords\s+\w*\s*\{([^{}]+)", source)[1])
    uvs = rows(uv_block[1:], 2)
    assert int(normal_block[0]) == int(uv_block[0]) == len(uvs) == count
    assert max(indices) < count

    if bone:
        vertices = [transform(vertex, pose[bone], 1) for vertex in vertices]
        normals = [transform(normal, pose[bone], 0) for normal in normals]
    else:
        skin = defaultdict(list)
        for block in re.finditer(r'\bSkinWeights\s*\{\s*"([^"]+)";([^}]+)', source):
            total, *weights = numbers(block[2])
            total = int(total)
            matrix = multiply(weights[-16:], pose[block[1]])
            for index, weight in zip(weights[:total], weights[total:-16], strict=True):
                if weight:
                    skin[int(index)].append((weight, matrix))

        for index, influences in skin.items():
            total = sum(weight for weight, _ in influences)
            for vectors, point in ((vertices, 1), (normals, 0)):
                posed = [transform(vectors[index], matrix, point) for _, matrix in influences]
                vectors[index] = [sum(weight * value for (weight, _), value in zip(influences, axis)) / total
                                  for axis in zip(*posed)]
    return vertices, normals, uvs, indices


def asset_name(name):
    return (name.replace("\\", "/").lower().removeprefix("x:")
            .removeprefix("media/models_x/").removesuffix(".x"))


def write_preview(media, target, look, clothing):
    assets = bytearray()
    models = {}
    textures = {}
    model_dir = media / "models_X"
    texture_dir = media / "textures"
    model_paths = {path.relative_to(model_dir).with_suffix("").as_posix().lower(): path
                   for path in model_dir.rglob("*") if path.suffix.lower() == ".x"}
    texture_paths = {path.relative_to(texture_dir).with_suffix("").as_posix().lower(): path
                     for path in texture_dir.rglob("*.png")}
    poses = {body: idle_pose(read_mesh(media / "anims_X" / name / f"{name}_Idle.X"))
             for body, name in BODIES.items()}

    def mesh(name, body, bone=None):
        name = asset_name(name)
        key = f"{body}/{name}"
        if key not in models:
            v, n, uv, faces = mesh_data(read_mesh(model_paths[name]), poses[body], bone)
            assets.extend(bytes(-len(assets) % 4))
            models[key] = [len(assets), len(v), len(faces)]
            for position, normal, coords in zip(v, n, uv, strict=True):
                assets.extend(pack("<8f", *position, *normal, *coords))
            assets.extend(pack(f"<{len(faces)}H", *faces))
        return key

    def texture(name):
        key = asset_name(name)
        if key not in textures:
            data = texture_paths[key].read_bytes()
            textures[key] = [len(assets), len(data)]
            assets.extend(data)
        return key

    def style(row, body):
        name = row.findtext("model")
        result = {}
        if name:
            result["mesh"] = mesh(name, body)
            result["texture"] = texture(row.findtext("texture"))
        if alternatives := row.findall("alternate"):
            result["alternates"] = {alt.get("category"): alt.get("style") for alt in alternatives}
        return result

    bodies = {
        body: {
            "mesh": mesh(f"skinned/{body}body", body),
            "skin": [texture(f"body/{body}body0{index+1}") for index in range(len(look["skin"]))],
            "stubble": texture(f"body/stubble/{body[0]}_hair_stubble"),
        }
        for body in BODIES
    }
    bodies["male"]["chestHair"] = [texture(key + "a") for key in bodies["male"]["skin"]]
    beard_stubble = texture("body/stubble/m_beard_stubble")
    hairs = ElementTree.parse(media / "hairStyles/hairStyles.xml").getroot()
    beards = ElementTree.parse(media / "hairStyles/beardStyles.xml").getroot()
    hair = {body: {row.findtext("name"): style(row, body) for row in hairs.findall(body)}
            for body in BODIES}
    beard = {row.findtext("name"): style(row, "male") for row in beards.findall("style")}
    location_source = (media / "lua/shared/NPCs/BodyLocations.lua").read_text(encoding="utf-8-sig")
    location_order = [name.replace("_", "").lower() for name in
                      re.findall(r"getOrCreateLocation\(ItemBodyLocation\.(\w+)\)", location_source)]
    garments = {}
    for item, definition in clothing.items():
        body_location = look["garments"][item]["body"].replace("_", "").lower()
        item_meshes = {}
        for body in BODIES:
            name = definition.findtext(f"m_{body.capitalize()}Model")
            if name and name != "null":
                item_meshes[body] = mesh(name, body, definition.findtext("m_AttachBone"))
        item_textures = [texture(row.text) for row in
                         definition.findall("textureChoices" if item_meshes else "m_BaseTextures")]
        assert item_textures and len(item_textures) == look["garments"][item].get("variants", 1), item
        garment = {"textures": item_textures, "order": location_order.index(body_location)}
        if item_meshes:
            garment["meshes"] = item_meshes
            if masks := definition.findall("m_Masks"):
                garment["masks"] = [texture(f"Body/Masks/{part}") for mask in masks
                                    for part in MASK_PARTS[int(mask.text)].split()]
        if hat := definition.findtext("m_HatCategory"):
            garment["hat"] = hat
        garments[item] = garment

    manifest = {"bodies": bodies, "hair": hair, "beard": beard, "beardStubble": beard_stubble,
                "garments": garments, "models": models, "textures": textures}
    # The trailer locates the manifest without changing the mesh and texture offsets.
    offset = len(assets)
    assets.extend(json.dumps(manifest, separators=(",", ":")).encode())
    assets.extend(pack("<I", offset))
    (target / "preview.bin").write_bytes(assets)
