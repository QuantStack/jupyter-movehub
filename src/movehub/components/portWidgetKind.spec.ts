/* Distributed under the terms of the Modified BSD License. */

import {
  portWidgetKind,
  POWER_MOTOR_TYPES,
  TACHO_MOTOR_TYPES
} from './portWidgetKind';

describe('portWidgetKind', () => {
  it('maps tacho motors to the tacho-motor widget', () => {
    for (const deviceType of TACHO_MOTOR_TYPES) {
      expect(portWidgetKind(deviceType)).toBe('tacho-motor');
    }
  });

  it('maps plain power motors to the power-motor widget', () => {
    for (const deviceType of POWER_MOTOR_TYPES) {
      expect(portWidgetKind(deviceType)).toBe('power-motor');
    }
  });

  it('maps the vision sensor to the vision-sensor widget', () => {
    expect(portWidgetKind('Vision Sensor')).toBe('vision-sensor');
  });

  it('maps empty ports to the generic widget', () => {
    expect(portWidgetKind(undefined)).toBe('generic');
  });

  it('maps device types without a dedicated widget to the generic widget', () => {
    expect(portWidgetKind('Button')).toBe('generic');
    expect(portWidgetKind('Internal Tilt')).toBe('generic');
    expect(portWidgetKind('Technic Color Sensor')).toBe('generic');
    expect(portWidgetKind('Duplo Train Base Speaker')).toBe('generic');
  });
});
