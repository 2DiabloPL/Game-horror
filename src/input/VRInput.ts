import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import type { PlayerRig } from '../player/PlayerRig';

export interface VRActions {
  press(hand: number): void;
  release(hand: number): void;
  flashlight(): void;
  jump(): void;
  sessionChanged(active: boolean): void;
}

export class VRInput {
  readonly grips: ReturnType<THREE.WebXRManager['getControllerGrip']>[];
  readonly aims: ReturnType<THREE.WebXRManager['getController']>[];
  readonly movement = new THREE.Vector2();
  private sources: (XRInputSource | null)[] = [null, null];
  private turning = false;
  private primaryButtons = [false, false];
  private jumpButtons = [false, false];

  constructor(
    private renderer: THREE.WebGLRenderer,
    private player: PlayerRig,
    private actions: VRActions,
    container: HTMLElement,
  ) {
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType('local-floor');
    this.grips = [renderer.xr.getControllerGrip(0), renderer.xr.getControllerGrip(1)];
    this.aims = [renderer.xr.getController(0), renderer.xr.getController(1)];
    for (let hand = 0; hand < 2; hand++) {
      player.root.add(this.grips[hand], this.aims[hand]);
      this.grips[hand].add(
        new THREE.Mesh(
          new THREE.BoxGeometry(0.06, 0.09, 0.14),
          new THREE.MeshStandardMaterial({ color: '#bbc5c5' }),
        ),
      );
      const ray = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(),
          new THREE.Vector3(0, 0, -2.5),
        ]),
        new THREE.LineBasicMaterial({
          color: '#b4d7bb',
          transparent: true,
          opacity: 0.35,
        }),
      );
      this.aims[hand].add(ray);
      this.aims[hand].addEventListener('connected', (event) => {
        this.sources[hand] = event.data;
      });
      this.aims[hand].addEventListener('disconnected', () => {
        actions.release(hand);
        this.sources[hand] = null;
        this.jumpButtons[hand] = false;
      });
      this.aims[hand].addEventListener('selectstart', () => actions.press(hand));
      this.aims[hand].addEventListener('selectend', () => actions.release(hand));
    }
    renderer.xr.addEventListener('sessionstart', () => {
      player.setVR(true);
      actions.sessionChanged(true);
    });
    renderer.xr.addEventListener('sessionend', () => {
      actions.release(0);
      actions.release(1);
      player.setVR(false);
      actions.sessionChanged(false);
    });
    this.addEntry(container);
  }

  private addEntry(container: HTMLElement): void {
    const control = VRButton.createButton(this.renderer, {
      optionalFeatures: ['local-floor'],
    });
    const button =
      control instanceof HTMLButtonElement ? control : document.createElement('button');
    button.type = 'button';
    button.classList.add('menu-button');
    button.disabled = button !== control;
    if (button === control) {
      // Three.js nadal odpowiada za wykrywanie gogli i otwieranie sesji.
      const labels: Record<string, string> = {
        'ENTER VR': 'Graj w VR',
        'EXIT VR': 'Wyjdź z VR',
        'VR NOT SUPPORTED': 'VR niedostępne',
        'VR NOT ALLOWED': 'VR zablokowane',
      };
      new MutationObserver(() => {
        const status = button.textContent ?? '';
        if (!(status in labels)) return;
        button.textContent = labels[status];
        button.disabled = status !== 'ENTER VR' && status !== 'EXIT VR';
        button.removeAttribute('style');
      }).observe(button, { childList: true });
      button.textContent = 'Sprawdzanie VR…';
    } else
      button.textContent = window.isSecureContext ? 'VR niedostępne' : 'VR wymaga HTTPS';
    container.append(button);
  }

  get active(): boolean {
    return this.renderer.xr.isPresenting;
  }

  update(): void {
    this.movement.set(0, 0);
    if (!this.active) return;
    for (let hand = 0; hand < 2; hand++) {
      const source = this.sources[hand];
      const gamepad = source?.gamepad;
      if (!source || !gamepad) continue;
      const axes = gamepad.axes;
      const x = axes.length >= 4 ? axes[2] : (axes[0] ?? 0);
      const y = axes.length >= 4 ? axes[3] : (axes[1] ?? 0);
      if (source.handedness === 'left')
        this.movement.set(Math.abs(x) > 0.18 ? x : 0, Math.abs(y) > 0.18 ? y : 0);
      if (source.handedness === 'right') {
        if (Math.abs(x) > 0.65 && !this.turning) {
          this.player.snapTurn(
            (-Math.sign(x) * Math.PI) / 6,
            this.renderer.xr.getCamera(),
          );
          this.turning = true;
        }
        if (Math.abs(x) < 0.3) this.turning = false;
      }
      const primary = gamepad.buttons[4]?.pressed ?? false;
      if (primary && !this.primaryButtons[hand]) this.actions.flashlight();
      this.primaryButtons[hand] = primary;
      const jump = gamepad.buttons[5]?.pressed ?? false;
      if (jump && !this.jumpButtons[hand]) this.actions.jump();
      this.jumpButtons[hand] = jump;
    }
  }

  pulse(hand: number, strength = 0.3): void {
    const actuator = this.sources[hand]?.gamepad?.hapticActuators?.[0];
    void actuator?.pulse(strength, 70).catch(() => {});
  }
}
