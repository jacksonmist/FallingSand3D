import * as THREE from './js/three.module.js';
import {VoxelChunk} from "./js/VoxelChunk.js";
import {OrbitControls} from "./js/OrbitControls.js";

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
    75,
    window.innerWidth / window.innerHeight,
    0.1,
    1000
);

const renderer = new THREE.WebGLRenderer();
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const clock = new THREE.Clock();
const tickRate = 24.0; // Amount of simulation ticks per second
let accumulator = 0.0;
let tick = 0;
let simPaused = false;
let simShouldStep = false;

const SIZE = 50;
const grid = new Uint8Array(SIZE ** 3);
const moved = new Uint8Array(SIZE ** 3);
const idx = (x, y, z) => x + (y * SIZE )+ (z * SIZE * SIZE);
let simChanged = true;

// Adds some controls that orbit the camera around some point with the mouse.
const controls = new OrbitControls(camera, renderer.domElement);
camera.position.set(SIZE, SIZE, SIZE + 5);

const bounds = new THREE.Box3(
	new THREE.Vector3(-SIZE / 2, -SIZE / 2, -SIZE / 2),
	new THREE.Vector3(SIZE / 2, SIZE / 2, SIZE / 2),
);

scene.add(new THREE.Box3Helper(bounds, 0xFFFFFF));

const AIR = 0;
const SAND = 1;
const STONE = 2;
const WOOD = 3;
const FIRE = 4;
const FIRE_BURNOUT_CHANCE = 0.25;
const FIRE_SPREAD_CHANCE = 0.5

grid[idx(4, SIZE - 1, 4)] = SAND;
grid[idx(4, SIZE - 2, 4)] = SAND;
grid[idx(4, 7, 4)] = SAND;
grid[idx(4, 6, 4)] = SAND;
grid[idx(4, 5, 4)] = SAND;
grid[idx(4, 4, 4)] = SAND;
grid[idx(4, 3, 4)] = SAND;
grid[idx(4, 2, 4)] = SAND;
grid[idx(4, 1, 4)] = SAND;
grid[idx(4, 0, 4)] = SAND;
grid[idx(4, 9, 5)] = STONE;

let diagIdx = 0;
const diagDX = [0, 1, 1, 1, 0, -1, -1, -1];
const diagDZ = [1, 1, 0, -1, -1, -1, 0, 1];

// VoxelChunk renderer setup

const loader = new THREE.FileLoader();
const voxelMat = new THREE.ShaderMaterial({
    vertexShader: await loader.loadAsync("./glsl/instanceVertex.vs.glsl"),
    fragmentShader: await loader.loadAsync("./glsl/instanceFragment.fs.glsl")
})

const chunk = new VoxelChunk(voxelMat, SIZE, SIZE, SIZE);

const colorSand = new THREE.Color(0.90, 0.85, 0.66);
const colorStone = new THREE.Color(0.61, 0.61, 0.61);
const colorWood = new THREE.Color(0.36, 0.22, 0.11);
const colorFire = new THREE.Color(0.99, 0.43, 0.09);
const colorWhite = new THREE.Color(1.0, 1.0, 1.0);

function color(id) {
    if (id === SAND) return colorSand;
	if (id === STONE) return colorStone;
	if (id === WOOD) return colorWood;
	if (id === FIRE) return colorFire;
    return colorWhite;
}

for (let i = 0; i < grid.length; i++) chunk.setVoxelIndex(i, grid[i]);
chunk.computeVisibleFaces();
chunk.constructMesh(color);

scene.add(chunk.mesh);

renderer.setAnimationLoop(animate);

// Some debug controls.
window.addEventListener("keyup", (event) => {
    if (event.key === "w") voxelMat.wireframe = !voxelMat.wireframe;
    if (event.key === "e") simPaused = !simPaused;
    if (event.key === "s") simShouldStep = true;
});

// VoxelChunk renderer setup end

function animate(time){
    controls.update();

	if (!simPaused) accumulator += clock.getDelta();
	if (accumulator >= (1.0 / tickRate) || simShouldStep) {
		accumulator = 0;
        simShouldStep = false;
		updateSimulation(time);
	}
	if (simChanged) rebuildMesh();

	renderer.render(scene, camera);
}

function updateSimulation(time){
	tick++;
	diagIdx = Math.floor(Math.random() * 8);
	moved.fill(0);
	for (let y = 0; y < SIZE; y++){
		for (let z = 0; z < SIZE; z++){
			for (let x = 0; x < SIZE; x++){
				const i = idx(x, y, z);
				if (grid[i] !== AIR){
					updateGrains(i);
				}
			}
		}
	}
}

function rebuildMesh() {
	for (let i = 0; i < grid.length; i++) chunk.setVoxelIndex(i, grid[i]);
	chunk.computeVisibleFaces();
    chunk.constructMesh(color);
	simChanged = false;
}

function updateGrains(currIdx){
	switch (grid[currIdx]) {
		case SAND:
			updateSand(currIdx);
			break;
		case STONE:
			updateStone(currIdx);
			break;
		case FIRE:
			updateFire(currIdx);
			break;
	}
}

function updateSand(currIdx){
	const x = currIdx % SIZE;
	const y = Math.floor(currIdx / SIZE) % SIZE;
	const z = Math.floor(currIdx / (SIZE * SIZE));
	let nx = x, ny = y, nz = z;
	let moved = false;
	if (y === 0) {
		return;
	}
	const down = currIdx - SIZE;
	if (grid[down] === AIR || grid[down] === FIRE){
		ny -= 1;
		moved = true;
	}
	else {
		let j = diagIdx;
		for (let i = 0; i < 8; i++){
			if (j === 8){
				j = 0;
			}
			const dx = x + diagDX[j], dy = y - 1, dz = z + diagDZ[j];
			if (checkValidPosition(dx, dy, dz) && grid[idx(dx, dy, dz)] === AIR){
				nx = dx;
                ny = dy;
                nz = dz;
				moved = true;
				break;
			}
			j++;
		}
	}

	if (moved){
		grid[currIdx] = AIR;
		grid[idx(nx, ny, nz)] = SAND;
		simChanged = true;
	}
}

function updateStone(currIdx) {
	const x = currIdx % SIZE;
	const y = Math.floor(currIdx / SIZE) % SIZE;
	const z = Math.floor(currIdx / (SIZE * SIZE));
	let nx = x, ny = y, nz = z;
	let moved = false;
	if (y === 0) {
		return;
	}
	const down = currIdx - SIZE;

	if (grid[down] === FIRE) grid[down] = AIR;
	let swap = grid[down];

	if (grid[down] !== STONE) {
		ny -= 1;
		moved = true;
	}
	if (moved) {
		grid[currIdx] = swap;
		grid[idx(nx, ny, nz)] = STONE;
		simChanged = true;
	}
}

function updateFire(currIdx) {
	if (moved[currIdx]) return;
	const x = currIdx % SIZE;
	const y = Math.floor(currIdx / SIZE) % SIZE;
	const z = Math.floor(currIdx / (SIZE * SIZE));
	let nx = x, ny = y, nz = z;
	let didMove = false;
	let stopped = false;
	let queueBurnout = false;
	const up = currIdx + SIZE;
	const burnout = Math.random() < FIRE_BURNOUT_CHANCE;
	if (y === SIZE - 1) {
		if (burnout){
			queueBurnout = true;
		}
		stopped = true;
	}

	if (!stopped && grid[up] === AIR) {
		ny += 1;
		didMove = true;
	}
	else if (!stopped && grid[up] !== AIR) {
		let j = diagIdx;
		for (let i = 0; i < 8; i++){
			if (j === 8){
				j = 0;
			}
			const dx = x + diagDX[j], dy = y + 1, dz = z + diagDZ[j];
			if (checkValidPosition(dx, dy, dz) && grid[idx(dx, dy, dz)] === AIR){
				nx = dx;
                ny = dy;
                nz = dz;
				didMove = true;
				break;
			}
			j++;
		}
	}

	if (didMove) {
		grid[currIdx] = AIR;
		grid[idx(nx, ny, nz)] = FIRE;
		moved[idx(nx, ny, nz)] = 1;
	}
	else if (burnout) {
		queueBurnout = true;
	}

	const neighbors = getNeighbors(nx, ny, nz);
	for (let i = 0; i < neighbors.length; i++){
		const spread = Math.random() < FIRE_SPREAD_CHANCE;
		if (spread && grid[neighbors[i]] === WOOD) {
			grid[neighbors[i]] = FIRE;
		}
	}

	if (queueBurnout) grid[currIdx] = AIR;
	simChanged = true;
}

function getNeighbors(px, py, pz) {
	const neighbors = [];

	for (let x = -1; x < 2; x++){
		for (let y = -1; y < 2; y++){
			for (let z = -1; z < 2; z++){
				if (x === 0 && y === 0 && z === 0) continue;
				const nx = px + x, ny = py + y, nz = pz + z;
				if (checkValidPosition(nx, ny, nz)) neighbors.push(idx(nx, ny, nz));
			}
		}
	}

	return neighbors;
}

function checkValidPosition(x, y, z){
	return x >= 0 && x < SIZE && y >= 0 && y < SIZE && z >= 0 && z < SIZE;
}