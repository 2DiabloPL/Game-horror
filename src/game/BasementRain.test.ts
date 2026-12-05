import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { schoolFixture } from './SchoolFixture';
import { Weather, OUTDOOR_GROUND_HEIGHT } from '../effects/Weather';

test('rain is disabled for basement cameras and restored for cameras above ground', () => {
  const weather = new Weather(schoolFixture());
  const rain = weather.group.children.find(child => child instanceof THREE.Mesh && (child.material as THREE.ShaderMaterial).uniforms.uCameraRain) as THREE.Mesh;
  assert.ok(rain);
  const uniforms = (rain.material as THREE.ShaderMaterial).uniforms;
  const camera = new THREE.PerspectiveCamera();
  const sample = (height: number) => {
    camera.position.set(0, height, 0); camera.updateMatrixWorld(true);
    (rain.onBeforeRender as any)(null, null, camera);
    return uniforms.uCameraRain.value;
  };
  assert.equal(sample(1.5), 0);
  assert.equal(sample(4.8), 1);
  assert.equal(sample(2.66), 1);
  assert.equal(sample(1.5), 0);
  assert.equal(uniforms.uMinRainY.value, OUTDOOR_GROUND_HEIGHT);
});
