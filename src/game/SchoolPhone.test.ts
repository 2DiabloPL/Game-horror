import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SchoolPhone } from '../ui/SchoolPhone';
import { SchoolItem } from '../interactions/SchoolItem';

test('drawing after world reset never restores the old floating phone label', () => {
  // Only raster drawing is stubbed; visibility, transforms, grab state and
  // the reset/draw lifecycle use the real Three.js objects and phone component.
  const previous = globalThis.document;
  globalThis.document = {
    createElement: () => ({
      getContext: () => ({ fillRect() {}, fillText() {} }),
    }),
  } as unknown as Document;
  try {
    const root = new THREE.Group();
    const object = new THREE.Group();
    const legacyLabel = new THREE.Group();
    object.add(legacyLabel);
    root.add(object);
    const item = new SchoolItem(object, {
      id: 'phone',
      Kind: 0,
      Index: 0,
      Socket: 0,
      Prompt: '',
      HomePosition: { x: 0, y: 0, z: 0 },
      Anchor: { x: 0, y: 0, z: 0 },
      Spout: '0',
      Indicator: '0',
      Line: '0',
    });
    const textures = Array.from({ length: 3 }, () => new THREE.Texture());
    const phone = new SchoolPhone(item, new THREE.PerspectiveCamera(), {
      channels: ['Wejście', 'Korytarz', 'Piwnica'],
      texture: (index) => textures[index],
    });
    legacyLabel.visible = true; // SchoolWorld restores original scene visibility.
    item.holder = 2;
    phone.update(0.5, true, false);
    phone.advance(true);
    phone.update(0.5, true, false);
    assert.equal(phone.screen.visible, true);
    assert.equal(phone.liveChannel, null);
    phone.update(0.5, false, false);
    assert.equal(phone.liveChannel, 0);
    item.holder = null;
    phone.update(0.5, false, false);
    assert.equal(object.visible, false);
    item.holder = 2;
    phone.update(0.5, false, false);
    assert.equal(object.visible, true);
    assert.equal(phone.liveChannel, 0);
    phone.reset();
    phone.update(0.5, true, false);
    assert.equal(object.visible, true);
    assert.equal(
      legacyLabel.visible,
      false,
      'old world text must stay hidden after reset',
    );
    assert.equal(phone.screen.visible, true);
  } finally {
    globalThis.document = previous;
  }
});
