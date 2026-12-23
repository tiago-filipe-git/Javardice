// ============================================================
// JAVARDICE - Gestor de Comandos / Gamepads (Gamepad API)
// Suporta Xbox, PlayStation, Switch Pro e comandos USB/BT.
// Permite varios comandos ligados em simultaneo (couch co-op!).
// ============================================================

export interface PadSample {
  index: number;
  id: string;
  dx: number;
  dy: number;
  shove: boolean;
  dash: boolean;
  jump: boolean;
  sabotage: boolean;
  rollOrStart: boolean;
}

const DEADZONE = 0.2;

export class GamepadManager {
  private prevButtons = new Map<number, boolean[]>();
  private onChange?: (count: number, names: string[]) => void;

  constructor(onChange?: (count: number, names: string[]) => void) {
    this.onChange = onChange;
    window.addEventListener('gamepadconnected', () => this.notify());
    window.addEventListener('gamepaddisconnected', () => this.notify());
  }

  getConnected(): Gamepad[] {
    if (!navigator.getGamepads) return [];
    const list = navigator.getGamepads();
    const out: Gamepad[] = [];
    for (let i = 0; i < list.length; i++) {
      const g = list[i];
      if (g && g.connected) out.push(g);
    }
    return out;
  }

  private notify(): void {
    const pads = this.getConnected();
    this.onChange?.(pads.length, pads.map(p => p.id));
  }

  private dead(v: number): number {
    return Math.abs(v) < DEADZONE ? 0 : (v - Math.sign(v) * DEADZONE) / (1 - DEADZONE);
  }

  poll(): PadSample[] {
    const pads = this.getConnected();
    const samples: PadSample[] = [];

    for (const g of pads) {
      const prev = this.prevButtons.get(g.index) || [];
      const cur = g.buttons.map(b => b.pressed || b.value > 0.5);
      const justPressed = (idx: number) => Boolean(cur[idx] && !prev[idx]);

      let dx = this.dead(g.axes[0] || 0);
      let dy = this.dead(g.axes[1] || 0);

      // D-pad fallback (standard mapping: 12=Up, 13=Down, 14=Left, 15=Right)
      if (cur[12]) dy -= 1;
      if (cur[13]) dy += 1;
      if (cur[14]) dx -= 1;
      if (cur[15]) dx += 1;

      const len = Math.hypot(dx, dy);
      if (len > 1) { dx /= len; dy /= len; }

      samples.push({
        index: g.index,
        id: g.id,
        dx,
        dy,
        // A (0) = Saltar
        jump: justPressed(0),
        // X (2) ou B (1) = Empurrar / Frigideira
        shove: justPressed(2) || justPressed(1),
        // Y (3), RB (5), RT (7) = Dash
        dash: justPressed(3) || justPressed(5) || justPressed(7),
        // LB (4), LT (6) = Sabotagem
        sabotage: justPressed(4) || justPressed(6),
        // Start (9) = Rolar dado / Iniciar
        rollOrStart: justPressed(9),
      });

      this.prevButtons.set(g.index, cur);
    }

    return samples;
  }

  rumble(padIndex = 0, strength = 0.6, durationMs = 160): void {
    const pad = this.getConnected().find(p => p.index === padIndex);
    const actuator = (pad as any)?.vibrationActuator;
    if (actuator?.playEffect) {
      actuator
        .playEffect('dual-rumble', {
          startDelay: 0,
          duration: durationMs,
          weakMagnitude: strength * 0.6,
          strongMagnitude: strength,
        })
        .catch(() => {});
    }
  }
}
