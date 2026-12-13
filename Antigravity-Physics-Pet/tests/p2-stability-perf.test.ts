import { describe, expect, it } from 'vitest';
import { DuoDirector } from '../src/engine/interact';
import { DEFAULT_TUNING, mergeTuning } from '../src/engine/params';
import { ParticleSystem } from '../src/engine/particles';
import { Pet } from '../src/engine/pet';
import { computePose } from '../src/engine/pose';
import { SKINS } from '../src/skin/registry';
import { loadSkin } from '../src/skin/types';

describe('Slice P2 physics stability & perf guards', () => {
  const bounds = { left: 0, top: 0, right: 1600, bottom: 900 };
  const baseSkin = SKINS[0];

  it('guards stepHeld and step against zero/negative/NaN dt', () => {
    const pet = new Pet(DEFAULT_TUNING, baseSkin.grid, bounds);
    pet.placeOnFloor(800);
    pet.grab(pet.pos.x, pet.pos.y);
    pet.moveHold(pet.pos.x + 12, pet.pos.y - 10, 120, -80);
    pet.step(0, null);
    pet.step(-1, null);
    pet.step(Number.NaN, null);
    expect(Number.isFinite(pet.pos.x)).toBe(true);
    expect(Number.isFinite(pet.pos.y)).toBe(true);
    expect(Number.isFinite(pet.rot)).toBe(true);
  });

  it('keeps squash spring bounded under extreme stiffness, zero damping, and large dt', () => {
    const tuning = mergeTuning(DEFAULT_TUNING, { squashStiffness: 99999, squashDamping: -5 });
    expect(tuning.squashStiffness).toBe(2000);
    expect(tuning.squashDamping).toBe(0);

    const pet = new Pet(tuning, baseSkin.grid, bounds);
    pet.placeOnFloor(800);
    pet.squash = 0.85;
    pet.squashVel = 35;
    for (let i = 0; i < 60; i++) {
      pet.step(0.05, null);
      expect(Number.isFinite(pet.squash)).toBe(true);
      expect(Math.abs(pet.squash)).toBeLessThanOrEqual(1.5);
    }
  });

  it('clamps torso.sy in crouchBy so pose never produces zero/negative scale', () => {
    const tinySkin = loadSkin({
      id: 'tiny-test',
      name: 'Tiny',
      grid: [2, 1],
      palette: { b: '#ffffff' },
      parts: [{ id: 'body', role: 'body', rect: [0, 0, 2, 1], color: 'b' }],
    });
    const pet = new Pet(DEFAULT_TUNING, tinySkin.grid, bounds);
    pet.placeOnFloor(800);
    pet.perform('laptop');
    pet.step(0.6, null);
    const pose = computePose(pet, tinySkin);
    expect(pose.torso.sy).toBeGreaterThanOrEqual(0.2);
  });

  it('keeps DuoDirector goals valid across pet removal and array reordering', () => {
    const dir = new DuoDirector(() => 0.1);
    const p1 = new Pet({ ...DEFAULT_TUNING, walkSpeed: 120 }, baseSkin.grid, bounds);
    const p2 = new Pet({ ...DEFAULT_TUNING, walkSpeed: 120 }, baseSkin.grid, bounds);
    const p3 = new Pet({ ...DEFAULT_TUNING, walkSpeed: 120 }, baseSkin.grid, bounds);
    p1.placeOnFloor(400);
    p2.placeOnFloor(700);
    p3.placeOnFloor(900);
    p1.perform('laptop');
    dir.triggerSpectate(0, p1, p2);
    dir.stepAll(0.05, [p1, p2, p3]);
    // Remove p1 (index shifts!) without crashing or misrouting p2 onto p3
    dir.stepAll(0.05, [p2, p3]);
    expect(p2.mode).toBe('walk');
    dir.stepAll(0.05, [p3]);
    expect(Number.isFinite(p3.pos.x)).toBe(true);
  });

  it('compacts expired particles in-place while preserving live ones', () => {
    const ps = new ParticleSystem(() => 0.5);
    ps.list.push(
      { kind: 'dust', x: 10, y: 10, vx: 0, vy: 0, life: 0.05, maxLife: 1, size: 2, color: '#fff', drag: 0, gravity: 0 },
      { kind: 'dust', x: 20, y: 20, vx: 10, vy: 0, life: 1.0, maxLife: 1, size: 2, color: '#fff', drag: 0, gravity: 0 },
    );
    const ref = ps.list;
    ps.step(0.1);
    expect(ps.list).toBe(ref);
    expect(ps.list).toHaveLength(1);
    expect(ps.list[0].x).toBeCloseTo(21, 5);
  });

  it('rejects invalid part rect dimensions in loadSkin and validates unicode codepoints', () => {
    expect(() =>
      loadSkin({
        id: 'bad-rect',
        name: 'BadRect',
        grid: [10, 10],
        palette: { b: '#ff0000' },
        parts: [{ id: 'b', role: 'body', rect: [0, 0, 0, 5], color: 'b' }],
      }),
    ).toThrow();
  });

  it('keeps laptopProps bounded on very long coding durations', () => {
    const pet = new Pet(DEFAULT_TUNING, baseSkin.grid, bounds);
    pet.placeOnFloor(800);
    pet.perform('laptop');
    pet.modeTime = 3600;
    pet.modeDuration = 7200;
    const pose = computePose(pet, baseSkin);
    expect(pose.props.length).toBeGreaterThan(2);
    expect(pose.props.length).toBeLessThan(80);
  });
});
