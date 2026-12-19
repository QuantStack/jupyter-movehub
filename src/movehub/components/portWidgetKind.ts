/* Distributed under the terms of the Modified BSD License. */

/**
 * Mapping from the device type of a port (as reported by the hub, using
 * the IO Type ID descriptions of the LEGO Wireless Protocol documentation)
 * to the kind of dashboard widget suited to that device.
 */

export type PortWidgetKind =
  'tacho-motor' | 'power-motor' | 'vision-sensor' | 'generic';

/** Motors with a rotation sensor: they accept angle/speed commands. */
export const TACHO_MOTOR_TYPES = [
  'External Motor with Tacho',
  'Internal Motor with Tacho',
  'Technic Large Linear Motor',
  'Technic XLarge Linear Motor',
  'Technic Medium Angular Motor',
  'Technic Large Angular Motor',
  'Technic Medium Angular Motor Grey',
  'Technic Large Angular Motor Grey'
];

/** Plain motors without rotation sensor: only unregulated power commands. */
export const POWER_MOTOR_TYPES = ['Motor', 'System Train Motor'];

/** Color & distance sensors. */
export const VISION_SENSOR_TYPES = ['Vision Sensor'];

/**
 * The kind of widget to display for a port holding a device of the given
 * type. Returns 'generic' for empty ports, unknown device types, and
 * device types without a dedicated widget yet.
 */
export function portWidgetKind(deviceType: string | undefined): PortWidgetKind {
  if (deviceType === undefined) {
    return 'generic';
  }
  if (TACHO_MOTOR_TYPES.includes(deviceType)) {
    return 'tacho-motor';
  }
  if (POWER_MOTOR_TYPES.includes(deviceType)) {
    return 'power-motor';
  }
  if (VISION_SENSOR_TYPES.includes(deviceType)) {
    return 'vision-sensor';
  }
  return 'generic';
}
