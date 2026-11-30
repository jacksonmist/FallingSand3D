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
const tickRate = 60.0; // Amount of simulation ticks per second
let accumulator = 0.0;
let tick = 0;
let simPaused = false;
let simShouldStep = false;

const SIZE = 75;
const MAX_LENGTH = SIZE * Math.sqrt(3);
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

const boundOffsets = new THREE.Vector3((SIZE - 1) / 2, (SIZE - 1) / 2, (SIZE - 1) / 2);

scene.add(new THREE.Box3Helper(bounds, 0xFFFFFF));

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let painting = false;
let brushRadius = 1;
const BRUSH_DENSITY = 0.7;

let selectedID = 0;

const AIR = 0;
const SAND = 1;
const STONE = 2;
const WOOD = 3;
const FIRE = 4;
const FIRE_BURNOUT_CHANCE = 0.25;
const FIRE_SPREAD_CHANCE = 0.5;
const WATER = 5;
const WATER_FLOW_CHANCE = 0.4;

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
const colorWater = new THREE.Color(0.22, 0.65, 0.86);
const colorWhite = new THREE.Color(1.0, 1.0, 1.0);

function color(id) {
    if (id === SAND) return colorSand;
	if (id === STONE) return colorStone;
	if (id === WOOD) return colorWood;
	if (id === FIRE) return colorFire;
	if (id === WATER) return colorWater;
    return colorWhite;
}

for (let i = 0; i < grid.length; i++) chunk.setVoxelIndex(i, grid[i]);
chunk.computeVisibleFaces();
chunk.constructMesh(color);

scene.add(chunk.mesh);

renderer.setAnimationLoop(animate);

// Some controls.
window.addEventListener("keyup", (event) => {
    if (event.key === "w") voxelMat.wireframe = !voxelMat.wireframe;
    if (event.key === "e") simPaused = !simPaused;
    if (event.key === "s") simShouldStep = true;
	if (event.key === String(AIR)) selectedID = AIR;
	if (event.key === String(SAND)) selectedID = SAND;
	if (event.key === String(STONE)) selectedID = STONE;
	if (event.key === String(WOOD)) selectedID = WOOD;
	if (event.key === String(FIRE)) selectedID = FIRE;
	if (event.key === String(WATER)) selectedID = WATER;
	if (event.key === "-") brushRadius = Math.max(0, brushRadius - 1);
	if (event.key === "+") brushRadius = Math.min(SIZE / 5, brushRadius + 1);
});

renderer.domElement.addEventListener('pointerdown', (event) => {
	updatePointer(event); 

	if (raycaster.ray.intersectsBox(bounds)) {
		painting = true;
		controls.enabled = false;
	} 
});

renderer.domElement.addEventListener('pointermove', (event) => { if (painting) updatePointer(event); });
renderer.domElement.addEventListener('pointerup', () => { painting = false; controls.enabled = true; });

function findPaintedCell(target) {
	raycaster.setFromCamera(pointer, camera);
	const hitPoint = new THREE.Vector3();

	if (raycaster.ray.intersectBox(bounds, hitPoint)){
		const dir = new THREE.Vector3();
		const farPoint = new THREE.Vector3();
		dir.subVectors(hitPoint, camera.position).normalize();

		const reverseRay = new THREE.Ray();

		reverseRay.origin.copy(hitPoint).addScaledVector(dir, MAX_LENGTH);
		reverseRay.direction.copy(dir).negate();
		reverseRay.intersectBox(bounds, farPoint);

		farPoint.add(boundOffsets);
		const candidate = new THREE.Vector3();
		candidate.set(
			Math.trunc(farPoint.x), 
			Math.trunc(farPoint.y),
			Math.trunc(farPoint.z)
		);

		while (grid[idx(candidate.x, candidate.y, candidate.z)] !== AIR) {
			farPoint.add(reverseRay.direction);
			candidate.set(
			Math.trunc(farPoint.x), 
			Math.trunc(farPoint.y),
			Math.trunc(farPoint.z)
			);
			if (!checkValidPosition(candidate.x, candidate.y, candidate.z)) {
				return false;
			}
		}
		target.copy(candidate)
		return true;
	};
}
function updatePointer(event){
	const rect = renderer.domElement.getBoundingClientRect();
	pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
	pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
	raycaster.setFromCamera(pointer, camera);
}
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

	const target = new THREE.Vector3();
	if (painting && findPaintedCell(target)) {
		const r = brushRadius;
		const r2 = (r + 0.5) * (r + 0.5);
		for (let dx = -r; dx <= r; dx++){
			for (let dy = -r; dy <= r; dy++){
				for (let dz = -r; dz <= r; dz++){
					if((dx * dx) + (dy * dy) + (dz * dz) > r2) continue;
					const x = target.x + dx, y = target.y + dy, z = target.z + dz;
					if(!checkValidPosition(x, y, z)) continue;
					if (Math.random() > BRUSH_DENSITY) continue;

					if (selectedID === AIR || grid[idx(x, y, z)] === AIR){
						grid[(idx(x, y, z))] = selectedID;
						simChanged = true;
					}
				}
			}
		}
		grid[idx(target.x, target.y, target.z)] = selectedID;
		simChanged = true;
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
		case WATER:
			updateWater(currIdx);
			break;
	}
}

function updateSand(currIdx){
	const x = currIdx % SIZE;
	const y = Math.floor(currIdx / SIZE) % SIZE;
	const z = Math.floor(currIdx / (SIZE * SIZE));
	let nx = x, ny = y, nz = z;
	let didMove = false;
	if (y === 0) {
		return;
	}
	const down = currIdx - SIZE;
	if (grid[down] === WATER){
		grid[down] = SAND;
		grid[currIdx] = WATER;
		moved[currIdx] = 1;
	}
	else if (grid[down] === AIR || grid[down] === FIRE){
		ny -= 1;
		didMove = true;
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
				didMove = true;
				break;
			}
			j++;
		}
	}

	if (didMove){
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

function updateWater(currIdx) {
	if (moved[currIdx]) return;
	const x = currIdx % SIZE;
	const y = Math.floor(currIdx / SIZE) % SIZE;
	const z = Math.floor(currIdx / (SIZE * SIZE));
	let nx = x, ny = y, nz = z;
	const flow = Math.random() < WATER_FLOW_CHANCE;
	const down = currIdx - SIZE;
	let didMove = false;

	if (grid[down] === AIR && y !== 0){
		ny -= 1;
		didMove = true;
	}
	else{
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
				didMove = true;
				break;
			}
			j++;
		}
	}

	if (!didMove && flow){
		const neighbors = getHorizontalNeighbors(nx, ny, nz);
		const startIdx = Math.floor(Math.random() * neighbors.length);
		for (let i = 0; i < neighbors.length; i++){
			const candidate = neighbors[(startIdx + i) % neighbors.length];
			if (grid[candidate] === AIR) {
				nx = candidate % SIZE;
				ny = Math.floor(candidate / SIZE) % SIZE;
				nz = Math.floor(candidate / (SIZE * SIZE));
				didMove = true;
				break;
			}
		}
	}

	if (didMove){
		grid[currIdx] = AIR;
		grid[idx(nx, ny, nz)] = WATER;
		simChanged = true;
	}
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

function getHorizontalNeighbors(px, py, pz) {
	const neighbors = [];
	for (let x = -1; x < 2; x++){
		for (let z = -1; z < 2; z++){
			if (x === 0 && z === 0) continue;
			const nx = px + x, nz = pz + z;
			if (checkValidPosition(nx, py, nz)) neighbors.push(idx(nx, py, nz));
		}
	}
	return neighbors;
}

function checkValidPosition(x, y, z){
	return x >= 0 && x < SIZE && y >= 0 && y < SIZE && z >= 0 && z < SIZE;
}