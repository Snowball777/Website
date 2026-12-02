import {
  AmbientLight, BoxGeometry, CylinderGeometry, DirectionalLight, Group,
  HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera,
  Scene, SphereGeometry, TorusGeometry, WebGLRenderer
} from 'three';

const turn = Math.PI / 2;
const ease = (progress, start, end) => 1 - (1 - Math.min(1, Math.max(0, (progress-start)/(end-start)))) ** 3;

export function createValveScene(canvas, context) {
  const renderer = new WebGLRenderer({canvas, context, alpha:true, antialias:true});
  renderer.setClearColor(0,0);
  const scene = new Scene();
  const camera = new PerspectiveCamera(34,1,.1,60);
  camera.position.set(0,1.2,9);
  scene.add(new HemisphereLight(0xe8f4f6,0x031119,2.1),new AmbientLight(0xffffff,.45));
  for (const [color,intensity,x,y,z] of [[0xdff7f3,2.2,-6,2,6],[0xffe3fa,2.7,5,6,4],[0x4fd1c1,2,-4,0,-3]]) {
    const light = new DirectionalLight(color,intensity);
    light.position.set(x,y,z);
    scene.add(light);
  }

  const rig = new Group();
  scene.add(rig);
  const metal = (color,metalness = .38,roughness = .36) => new MeshStandardMaterial({color,metalness,roughness});
  const teal = metal(0x0f8a80);
  const silver = metal(0xd4dde2);
  const bolt = metal(0x9aa6ad);
  const pink = metal(0xb8479f);
  const liner = metal(0xf3f5f4,0,.52);
  const bore = metal(0x071820,0,.9);
  const ghost = new MeshBasicMaterial({color:0x4fd1c1,wireframe:true,transparent:true,depthWrite:false});
  const scan = new MeshBasicMaterial({color:0x4fd1c1,transparent:true,depthWrite:false});
  const groupFor = () => {
    const part = new Group();
    rig.add(part);
    return part;
  };
  function mesh(parent,geometry,material,x=0,y=0,z=0,rx=0,ry=0,rz=0) {
    const object = new Mesh(geometry,material);
    object.position.set(x,y,z);
    object.rotation.set(rx,ry,rz);
    parent.add(object);
    return object;
  }
  const cylinder = (radius,height,faces=40,bottom=radius) => new CylinderGeometry(radius,bottom,height,faces);
  const ring = (radius,tube) => new TorusGeometry(radius,tube,10,56);
  const axial = (parent,geometry,material,x=0,y=0,z=0) => mesh(parent,geometry,material,x,y,z,0,0,turn);

  const blueprint = groupFor();
  mesh(blueprint,new SphereGeometry(1.04,18,12),ghost);
  axial(blueprint,new CylinderGeometry(.66,.66,2.7,18,4,true),ghost);
  for (const side of [-1,1]) axial(blueprint,cylinder(1.06,.22,24),ghost,side*1.42);
  mesh(blueprint,cylinder(.5,1,14),ghost,0,1.6);

  const body = groupFor();
  mesh(body,new SphereGeometry(1,40,30),teal);
  axial(body,cylinder(.62,2.6),teal);
  mesh(body,cylinder(.44,.6,32,.5),teal,0,1.02);
  for (const x of [-.55,.55]) mesh(body,ring(.82,.05),teal,x,0,0,0,turn);

  const lining = groupFor();
  axial(lining,cylinder(.46,3.02),liner);
  axial(lining,cylinder(.3,3.04),bore);

  const flangeGeometry = cylinder(1.05,.22);
  const flangeSeat = cylinder(.7,.16,40,.78);
  const boltShaft = cylinder(.065,.52,12);
  const boltHead = cylinder(.11,.1,6);
  const pipeGeometry = cylinder(.6,3);
  const ends = [-1,1].map(side => {
    const flange = groupFor();
    axial(flange,flangeGeometry,silver);
    axial(flange,flangeSeat,silver,-side*.18);
    const bolts = Array.from({length:8},(_,i) => {
      const part = groupFor();
      const angle = (i+.5)*Math.PI/4;
      const y = .82*Math.cos(angle), z = .82*Math.sin(angle);
      axial(part,boltShaft,bolt,0,y,z);
      axial(part,boltHead,bolt,side*.28,y,z);
      return part;
    });
    const pipe = groupFor();
    axial(pipe,flangeGeometry,silver,side*1.64);
    axial(pipe,pipeGeometry,silver,side*3.2);
    return {side,flange,bolts,pipe};
  });

  const bonnet = groupFor();
  mesh(bonnet,cylinder(.6,.12),teal,0,1.42);
  mesh(bonnet,cylinder(.32,.46,32,.42),teal,0,1.7);
  mesh(bonnet,cylinder(.085,1.1,20),silver,0,2.25);
  const wheel = groupFor();
  mesh(wheel,ring(.78,.075),pink,0,0,0,turn);
  mesh(wheel,cylinder(.16,.16,24),pink);
  const spoke = new BoxGeometry(1.56,.05,.08);
  for (let i=0; i<3; i++) mesh(wheel,spoke,pink,0,0,0,0,i*Math.PI/3);
  const scanRing = mesh(rig,ring(1.3,.012),scan,0,0,0,0,turn);

  let width = 0, height = 0;
  return {
    render(progress,w,h) {
      if (w<1 || h<1 || context.isContextLost()) return false;
      if (w!==width || h!==height) {
        width = w;
        height = h;
        camera.aspect = w/h;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(Math.min(devicePixelRatio || 1,1.5));
        renderer.setSize(w,h,false);
      }
      rig.rotation.set(.32-progress*.14,-.8+progress*1.45,0);
      // Keep the same composition as the rendered sequence on wide and narrow screens.
      rig.position.set(0,-.35,0);
      rig.scale.setScalar(Math.min(.9,(w/h)*.82));

      const build = ease(progress,0,.12);
      ghost.opacity = (.16+.44*build)*(1-ease(progress,.26,.4));
      blueprint.visible = ghost.opacity > .01;
      blueprint.scale.setScalar(.7+.3*build);
      blueprint.rotation.x = (1-build)*.6;

      const cast = ease(progress,.1,.26);
      body.visible = cast>0;
      body.position.y = (cast-1)*1.2;
      body.scale.setScalar(.85+.15*cast);
      const line = ease(progress,.26,.4);
      lining.visible = line>0;
      lining.position.x = (1-line)*7;

      const flange = ease(progress,.4,.54);
      const installed = ease(progress,.88,1);
      for (const end of ends) {
        end.flange.visible = flange>0;
        end.flange.position.x = end.side*(1.42+(1-flange)*3.5);
        end.flange.rotation.x = (1-flange)*Math.PI*2;
        end.bolts.forEach((part,i) => {
          const fastener = ease(progress,.54+i*.0075,.66);
          part.visible = fastener>0;
          part.position.x = end.side*(1.42+(1-fastener)*2.2);
          part.rotation.x = (1-fastener)*Math.PI*4;
        });
        end.pipe.visible = installed>0;
        end.pipe.position.x = end.side*(1-installed)*5;
      }

      const cover = ease(progress,.66,.78);
      bonnet.visible = cover>0;
      bonnet.position.y = (1-cover)*3.2;
      const actuator = ease(progress,.78,.88);
      wheel.visible = actuator>0;
      wheel.position.y = 2.72+(1-actuator)*3;
      wheel.rotation.y = (1-actuator)*Math.PI*3;

      const inspection = Math.min(1,Math.max(0,(progress-.91)/.09));
      scanRing.visible = inspection>0 && inspection<1;
      scanRing.position.x = -4.2+inspection*8.4;
      scan.opacity = .85*Math.sin(inspection*Math.PI);
      renderer.render(scene,camera);
      return !context.isContextLost();
    },
    dispose() {
      const resources = new Set();
      scene.traverse(object => {
        if (object.isMesh) resources.add(object.geometry).add(object.material);
      });
      resources.forEach(resource => resource.dispose());
      renderer.dispose();
    }
  };
}
