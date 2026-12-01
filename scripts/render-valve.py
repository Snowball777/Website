"""Render the conceptual BLTES valve assembly into transparent WebP sheets.

Run with Python, Pillow, NumPy and ModernGL in an EGL-capable environment:
    python scripts/render-valve.py
No dimensions or materials shown here represent a manufacturer specification.
"""
from math import cos, pi, sin
from pathlib import Path

import moderngl as gl
import numpy as np
from PIL import Image

WIDTH, HEIGHT, FRAMES = 720, 520, 72
TILES_X, TILES_Y = 4, 2
OUTPUT = Path(__file__).resolve().parent.parent / 'public' / 'media'

ctx = gl.create_standalone_context(backend='egl')
size = WIDTH, HEIGHT
framebuffer = ctx.framebuffer(
    [ctx.renderbuffer(size, components=4, samples=4)],
    ctx.depth_renderbuffer(size, samples=4),
)
resolved = ctx.simple_framebuffer(size, components=4)
framebuffer.use()
ctx.enable(gl.DEPTH_TEST)
program = ctx.program(
    vertex_shader='''
    #version 330
    in vec3 in_position, in_normal;
    uniform mat4 model, view, projection;
    out vec3 point, normal;
    out vec3 surface;
    void main() {
        vec4 pos = model * vec4(in_position, 1.0);
        point = pos.xyz;
        normal = normalize(mat3(model) * in_normal);
        surface = in_position;
        gl_Position = projection * view * pos;
    }
    ''',
    fragment_shader='''
    #version 330
    in vec3 point, normal, surface;
    uniform vec3 tint, camera;
    uniform float metal, roughness;
    uniform int blueprint;
    out vec4 colour;
    void main() {
        if (blueprint == 1) { colour = vec4(.22, .76, .73, .58); return; }
        vec3 n = normalize(normal), eye = normalize(camera - point);
        vec3 k = normalize(vec3(-.55, .82, 1.0));
        vec3 f = normalize(vec3(.65, .21, -.78));
        vec3 b = normalize(vec3(.9, .86, .45));
        float shade = .19 + .53 * max(dot(n,k),0.) + .32 * max(dot(n,f),0.)
                     + .20 * max(dot(n,b),0.) + .12 * (n.y * .5 + .5);
        float gloss = mix(96., 15., roughness);
        float key = pow(max(0.,dot(n,normalize(k+eye))),gloss);
        float fill = pow(max(0.,dot(n,normalize(f+eye))),gloss*.6);
        float rim = pow(max(0.,dot(n,normalize(b+eye))),gloss*.32);
        float grain = .96 + .07 * fract(sin(dot(surface.xy+surface.z, vec2(129.3,366.7))) * 4735.);
        vec3 base = tint * shade * grain;
        vec3 spec = (vec3(.78,.91,1.)*key + vec3(.35,.88,.84)*fill*.68
                   + vec3(.94,.76,.95)*rim*.53) * (.22+metal*.67);
        colour = vec4(pow(clamp(base + spec,0.,1.),vec3(.83)),1.0);
    }
    '''
)

def unit(vector):
    return vector / np.linalg.norm(vector)

camera = np.array([0., 3.45, 11.])
forward = unit(camera - np.array([0., .65, 0.]))
right = unit(np.cross([0., 1., 0.], forward))
up = np.cross(forward, right)
view = np.eye(4)
view[:3,:3] = [right, up, forward]
view[:3,3] = -view[:3,:3] @ camera
half_width = 4.45
half_height = half_width * HEIGHT / WIDTH
projection = np.diag([1/half_width, 1/half_height, -2/24, 1.])
projection[2,3] = -1
program['camera'].value = tuple(camera)

def write_matrix(name, matrix):
    program[name].write(np.asarray(matrix.T, dtype='f4').tobytes())

write_matrix('view', view)
write_matrix('projection', projection)

def rot_y(a):
    return np.array([[cos(a),0,sin(a),0],[0,1,0,0],[-sin(a),0,cos(a),0],[0,0,0,1]])

def moved(x=0,y=0,z=0):
    mat = np.eye(4)
    mat[:3,3] = (x,y,z)
    return mat

AXIS_Y = np.array([[0,-1,0,0],[1,0,0,0],[0,0,1,0],[0,0,0,1]])
TEAL = ((.03,.43,.39), .58, .39)
TEAL_DARK = ((.035,.32,.30), .57, .41)
WHITE = ((.85,.91,.89), .10, .46)
STEEL = ((.47,.54,.59), .89, .28)
BOLT = ((.44,.50,.52), .79, .29)
WHEEL = ((.62,.13,.45), .52, .35)
GASKET = ((.11,.14,.15), .14, .52)

def lathe(profile, segments=64, flat=False):
    """A closed cross-section rotated about X. Keep face edges crisp."""
    data = []
    for (x0,r0),(x1,r1) in zip(profile,profile[1:]):
        dx, dr = x1-x0, r1-r0
        length = np.hypot(dx,dr)
        if not length:
            continue
        for i in range(segments):
            a,b = (2*pi*j/segments for j in (i,i+1))
            def vertex(x,r,angle):
                arc = (a+b)/2 if flat else angle
                return (x, r*cos(angle), r*sin(angle), -dr/length, dx*cos(arc)/length, dx*sin(arc)/length)
            v = [vertex(x0,r0,a),vertex(x0,r0,b),vertex(x1,r1,b),vertex(x1,r1,a)]
            data.extend(v[j] for j in (0,1,2,0,2,3))
    return np.array(data,dtype='f4')

def outline(vertices):
    return vertices.reshape((-1,3,6))[:, [0,1,1,2,2,0], :].reshape((-1,6))

def solid(center, span, r, bevel=.03):
    left,right = center-span/2,center+span/2
    cut = min(bevel, span*.33,r*.4)
    return [(left,0),(left,r-cut),(left+cut,r),(right-cut,r),(right,r-cut),(right,0),(left,0)]

def hollow(center, span, radius, inner, bevel=.035):
    left,right = center-span/2,center+span/2
    cut = min(bevel,span*.32,(radius-inner)*.24)
    return [(left,inner+cut),(left,radius-cut),(left+cut,radius),(right-cut,radius),
            (right,radius-cut),(right,inner+cut),(right-cut,inner),(left+cut,inner),(left,inner+cut)]

def orb():
    profile = [(-.91*cos(i*pi/18), .93*sin(i*pi/18)) for i in range(19)]
    return lathe(profile)

def wheel():
    profile = [(sin(i*pi/10)*.069, .73+cos(i*pi/10)*.069) for i in range(21)]
    return lathe(profile[::-1],72)

parts = []
def add(stage, vertices, material, transform=None, offset=(0,0,0), delay=0, wire=False):
    if wire:
        vertices = outline(vertices)
    data = ctx.buffer(vertices.tobytes())
    vao = ctx.vertex_array(program,[(data,'3f 3f','in_position','in_normal')])
    parts.append((stage, vao, material, np.eye(4) if transform is None else transform, offset, delay, wire))

# Wireframe blueprint.
for profile in (hollow(0,2.62,.67,.39),hollow(-1.42,.23,1.02,.42),hollow(1.42,.23,1.02,.42)):
    add(0,lathe(profile,16),TEAL,wire=True)
add(0,lathe(solid(1.14,.8,.42),14),TEAL,AXIS_Y,wire=True)

# Cast housing, reinforced shoulders, and neck.
for shape, mat in [(orb(),TEAL),(lathe(hollow(0,2.61,.65,.40)),TEAL),(lathe(hollow(-.53,.18,.88,.50)),TEAL_DARK),(lathe(hollow(.53,.18,.88,.50)),TEAL_DARK)]:
    add(1,shape,mat,offset=(0,-.94,0))
add(1,lathe(solid(.94,.65,.47,.08)),TEAL,AXIS_Y,(0,-.94,0))
# Liner extends to the two mating faces.
add(2,lathe(hollow(0,2.94,.426,.355,.012)),WHITE,offset=(3,0,0))
for side in [-1,1]:
    add(2,lathe(hollow(side*1.36,.13,.55,.355,.016)),WHITE,offset=(3,0,0))
    add(3,lathe(hollow(side*1.42,.23,1.02,.369,.06)),STEEL,offset=(side*2.4,0,0))
    add(3,lathe(hollow(side*1.55,.043,.70,.37,.009)),GASKET,offset=(side*2.4,0,0))
    for i in range(8):
        a = (i+.5)*pi/4
        mat = moved(side*1.43, .82*cos(a), .82*sin(a))
        add(4,lathe(solid(0,.39,.049),12),BOLT,mat,(side*1.60,0,0),i*.025)
        add(4,lathe(solid(side*.18,.094,.107,.012),6,True),BOLT,mat,(side*1.60,0,0),i*.025)
        add(4,lathe(hollow(side*.126,.035,.115,.046,.006),24),STEEL,mat,(side*1.60,0,0),i*.025)

add(5,lathe(solid(1.32,.18,.57,.035)),STEEL,AXIS_Y,(0,1.62,0))
add(5,lathe([(1.40,0),(1.40,.49),(1.47,.50),(1.77,.32),(1.86,.32),(1.86,0)]),TEAL_DARK,AXIS_Y,(0,1.62,0))
add(5,lathe(solid(2.16,.74,.102,.023)),STEEL,AXIS_Y,(0,1.62,0))
for i in range(6):
    a=i*pi/3
    add(5,lathe(solid(1.43,.13,.058),6,True),BOLT,moved(.44*cos(a),0,.44*sin(a))@AXIS_Y,(0,1.62,0))
wheel_height = 2.53
add(6,wheel(),WHEEL,moved(0,wheel_height,0)@AXIS_Y,(0,1.24,0))
add(6,lathe(solid(wheel_height,.18,.17)),WHEEL,AXIS_Y,(0,1.24,0))
for i in range(3):
    add(6,lathe(solid(0,1.44,.057),24),WHEEL,moved(0,wheel_height,0)@rot_y(i*pi/3),(0,1.24,0))
for side in [-1,1]:
    add(7,lathe(hollow(side*2.66,2.06,.57,.40,.028)),STEEL,offset=(side*3.1,0,0))
    add(7,lathe(hollow(side*1.66,.19,1.02,.373,.045)),STEEL,offset=(side*3.1,0,0))
    add(7,lathe(hollow(side*3.52,.12,.625,.398,.025)),STEEL,offset=(side*3.1,0,0))

# Reveal successive groups. Render the explanatory wireframe only while the
# body is starting to assemble, using actual 3D geometry.
cues = [(0,.12),(.10,.24),(.24,.37),(.37,.50),(.50,.62),(.62,.74),(.74,.86),(.86,.99)]

def render(p):
    framebuffer.clear(0,0,0,0,depth=1.)
    root = rot_y(-.73+p*.28)
    for stage, vao, (colour, metal, rough), placement, offset, delay, wire in parts:
        start,end = cues[stage]
        raw = max(0., min(1.,(p-start-delay*(end-start))/(end-start)))
        if (wire and p >= .215) or (not wire and raw <= 0):
            continue
        ease = 1-(1-raw)**3
        transform = root @ moved(*(np.asarray(offset)*(1-ease))) @ placement
        write_matrix('model',transform)
        program['tint'].value = colour
        program['metal'].value = metal
        program['roughness'].value = rough
        program['blueprint'].value = int(wire)
        vao.render(gl.LINES if wire else gl.TRIANGLES)
    ctx.copy_framebuffer(resolved,framebuffer)
    pixels = np.frombuffer(resolved.read(components=4), np.uint8).reshape((HEIGHT,WIDTH,4)).copy()
    edge = (pixels[:,:,3] > 0) & (pixels[:,:,3] < 255)
    pixels[edge,:3] = np.clip(pixels[edge,:3].astype('f4') * 255 / pixels[edge,3,None],0,255)
    return Image.fromarray(pixels[::-1])

if __name__ == '__main__':
    tiles = TILES_X*TILES_Y
    for sheet in range(FRAMES//tiles):
        atlas = Image.new('RGBA',(WIDTH*TILES_X, HEIGHT*TILES_Y))
        for tile in range(tiles):
            p = (sheet*tiles+tile)/(FRAMES-1)
            atlas.paste(render(p),(tile%TILES_X*WIDTH,tile//TILES_X*HEIGHT))
        atlas.save(OUTPUT/f'valve-sheet-{sheet}.webp',quality=85,method=5)
    render(1).save(OUTPUT/'valve-poster.webp',quality=91,method=6)
