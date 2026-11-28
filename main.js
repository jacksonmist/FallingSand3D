import * as THREE from './js/three.module.js';

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
    75,
    window.innerWidth / window.innerHeight,
    0.1,
    1000
);

const renderer = new THREE.WebGLRenderer();
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setAnimationLoop(animate);
document.body.appendChild(renderer.domElement);

camera.position.set(15, 12, 25);
camera.lookAt(5, 4, 5);

const clock = new THREE.Clock();
const tickRate = 5.0; // Amount of simulation ticks per second
let accumulator = 0.0;
let tick = 0;

const SIZE = 10;
const grid = new Uint8Array(SIZE ** 3);
const idx = (x, y, z) => x + (y * SIZE )+ (z * SIZE * SIZE);
const gridPos = (i) => new THREE.Vector3(i % SIZE, Math.floor(i / SIZE) % SIZE, Math.floor(i / (SIZE * SIZE)));

const AIR = 0;
const SAND = 1;

grid[idx(4, 9, 4)] = SAND;
grid[idx(4, 8, 4)] = SAND;
grid[idx(4, 7, 4)] = SAND;
grid[idx(4, 6, 4)] = SAND;
grid[idx(4, 5, 4)] = SAND;
grid[idx(4, 4, 4)] = SAND;
grid[idx(4, 3, 4)] = SAND;
grid[idx(4, 2, 4)] = SAND;
grid[idx(4, 1, 4)] = SAND;
grid[idx(4, 0, 4)] = SAND;

let diagIdx = 0;
const diagDX = [0, 1, 1, 1, 0, -1, -1, -1];
const diagDZ = [1, 1, 0, -1, -1, -1, 0, 1];

const cubeGeometry = new THREE.BoxGeometry(1, 1, 1);
const sandMaterial = new THREE.MeshBasicMaterial( {color: 0xC2B280} );

// TEMPORARY RENDERER
const cubes = new Map();
function renderCube(x, y, z) {
  const key = `${x},${y},${z}`;
  if (cubes.has(key)) return; // already rendered

  const mesh = new THREE.Mesh(cubeGeometry, sandMaterial);
  mesh.position.set(x, y, z);
  scene.add(mesh);
  cubes.set(key, mesh);
}

function deRenderCube(x, y, z) {
  const key = `${x},${y},${z}`;
  const mesh = cubes.get(key);
  if (!mesh) return;

  scene.remove(mesh);
  cubes.delete(key);
}

for (let i = 0; i < grid.length; i++){
	if (grid[i] !== AIR){
		const pos = gridPos(i);
		renderCube(pos.x, pos.y, pos.z);
	}
}
// TEMPORARY RENDERER

function animate(time){
	accumulator += clock.getDelta();
	if (accumulator >= (1.0 / tickRate)) {
		accumulator = 0;
		updateSimulation(time);
	}
	renderer.render(scene, camera);
}

function updateSimulation(time){
	tick++;
	diagIdx = Math.floor(Math.random() * 8);
	for (let y = 0; y < SIZE; y++){
		for (let x = 0; x < SIZE; x++){
			for (let z = 0; z < SIZE; z++){
				const i = idx(x, y, z);
				if (grid[i] != AIR){
					updateGrains(i);
				}
			}
		}
	}
}

function updateGrains(currIdx){
	switch (grid[currIdx]) {
		case SAND:
			updateSand(currIdx);
			break
	}
}

function updateSand(currIdx){
	const startPos = gridPos(currIdx);
	let nx = startPos.x, ny = startPos.y, nz = startPos.z;
	let moved = false;
	if (startPos.y == 0) {
		return;
	}
	const down = currIdx - SIZE;
	if (grid[down] === AIR){
		ny -= 1;
		moved = true;
	}
	else {
		let j = diagIdx;
		for (let i = 0; i < 8; i++){
			if (j === 8){
				j = 0;
			}
			const dx = startPos.x + diagDX[j], dy = startPos.y - 1, dz = startPos.z + diagDZ[j];
			if (grid[idx(dx, dy, dz)] === AIR && checkValidPosition(dx, dy, dz)){
				nx = dx, ny = dy, nz = dz;
				moved = true;
				break;
			}
			j++;
		}
	}
	if (moved){
		grid[currIdx] = AIR;
		grid[idx(nx, ny, nz)] = SAND;
		deRenderCube(startPos.x, startPos.y, startPos.z);
		renderCube(nx, ny, nz);
	}
}

function checkValidPosition(x, y, z){
	return x >= 0 && x < SIZE && y >= 0 && y < SIZE && z >= 0 && z < SIZE;
}