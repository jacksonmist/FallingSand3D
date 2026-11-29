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
renderer.setAnimationLoop(animate);
document.body.appendChild(renderer.domElement);

// Adds some controls that orbit the camera around some point with the mouse.
const controls = new OrbitControls(camera, renderer.domElement);
camera.position.set(10, 10, 15);

const clock = new THREE.Clock();
const tickRate = 5.0; // Amount of simulation ticks per second
let accumulator = 0.0;
let tick = 0;
let simPaused = false;
let simShouldStep = false;

const SIZE = 10;
const grid = new Uint8Array(SIZE ** 3);
const moved = new Uint8Array(SIZE ** 3);
const idx = (x, y, z) => x + (y * SIZE )+ (z * SIZE * SIZE);
const gridPos = (i) => new THREE.Vector3(i % SIZE, Math.floor(i / SIZE) % SIZE, Math.floor(i / (SIZE * SIZE)));

const AIR = 0;
const SAND = 1;
const STONE = 2;
const WOOD = 3;
const FIRE = 4;
const FIRE_ACTIVE_CHANCE = 0.5;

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
grid[idx(4, 1, 5)] = FIRE;
grid[idx(4, 4, 5)] = WOOD;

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

	renderer.render(scene, camera);
}

function updateSimulation(time){
	tick++;
	diagIdx = Math.floor(Math.random() * 8);
	moved.fill(0);
	for (let y = 0; y < SIZE; y++){
		for (let x = 0; x < SIZE; x++){
			for (let z = 0; z < SIZE; z++){
				const i = idx(x, y, z);
				if (grid[i] !== AIR){
					updateGrains(i);
				}
			}
		}
	}

    // Recomputing all of this on every simulation tick is not always required and this could be more efficient, but it
    // works fine.
    for (let i = 0; i < grid.length; i++) chunk.setVoxelIndex(i, grid[i]);
    chunk.computeVisibleFaces();
    chunk.constructMesh(color);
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
	const startPos = gridPos(currIdx);
	let nx = startPos.x, ny = startPos.y, nz = startPos.z;
	let moved = false;
	if (startPos.y === 0) {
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
			const dx = startPos.x + diagDX[j], dy = startPos.y - 1, dz = startPos.z + diagDZ[j];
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
	}
}

function updateStone(currIdx) {
	const startPos = gridPos(currIdx);
	let nx = startPos.x, ny = startPos.y, nz = startPos.z;
	let moved = false;
	if (startPos.y === 0) {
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
	}
}

function updateFire(currIdx) {
	if (moved[currIdx]) return;
	const startPos = gridPos(currIdx);
	let nx = startPos.x, ny = startPos.y, nz = startPos.z;
	let didMove = false;
	let stopped = false;
	let queueBurnout = false;
	const up = currIdx + SIZE;
	const burnout = Math.random() < FIRE_ACTIVE_CHANCE;
	if (startPos.y === SIZE - 1) {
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
			const dx = startPos.x + diagDX[j], dy = startPos.y + 1, dz = startPos.z + diagDZ[j];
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
		const spread = Math.random() < FIRE_ACTIVE_CHANCE;
		if (spread && grid[neighbors[i]] === WOOD) {
			grid[neighbors[i]] = FIRE;
		}
	}

	if (queueBurnout) grid[currIdx] = AIR;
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