/* Distributed under the terms of the Modified BSD License. */

import { Hub } from './hub';
import { HubAsync } from './hubAsync';
import { HubControl } from '../hub-control';

const mockCharacteristic = () => ({
  addEventListener: jest.fn(),
  startNotifications: jest.fn(),
  writeValue: jest.fn((data: any) => Promise.resolve())
});

/**
 * Feed a raw message to the hub through the mocked characteristic,
 * as if it was received over BLE.
 */
const feedMessage = (
  characteristic: ReturnType<typeof mockCharacteristic>,
  bytes: number[]
) => {
  const call = characteristic.addEventListener.mock.calls.find(
    c => c[0] === 'characteristicvaluechanged'
  );
  const handler = call[1];
  handler({ target: { value: { buffer: new Uint8Array(bytes).buffer } } });
};

describe('Hub power motor commands', () => {
  let hub: Hub;
  let characteristic: ReturnType<typeof mockCharacteristic>;

  beforeEach(() => {
    characteristic = mockCharacteristic();
    hub = new Hub(
      characteristic as unknown as BluetoothRemoteGATTCharacteristic
    );
    // The loggers are assigned by the MoveHub in production.
    hub.log = jest.fn();
    hub.logDebug = jest.fn();
  });

  it('encodes StartPower (sub-command 0x01) for a single port', () => {
    // Port A is 0x00, 100% clockwise power is 0x64
    expect(Array.from(hub.encodeMotorPower('A', 100) as any)).toEqual([
      0x07, 0x00, 0x81, 0x00, 0x11, 0x01, 0x64
    ]);
  });

  it('encodes a negative power as a signed byte', () => {
    // Port B is 0x01, -100% is 0x9c in two's complement
    expect(Array.from(hub.encodeMotorPower('B', -100) as any)).toEqual([
      0x07, 0x00, 0x81, 0x01, 0x11, 0x01, 0x9c
    ]);
  });

  it('encodes a 0 power as float (motor stop)', () => {
    // Port C is 0x02
    expect(Array.from(hub.encodeMotorPower('C', 0) as any)).toEqual([
      0x07, 0x00, 0x81, 0x02, 0x11, 0x01, 0x00
    ]);
  });

  it('encodes the dual StartPower (sub-command 0x02) on the AB port', () => {
    // The joint AB port is 0x10, 50% is 0x32, -50% is 0xce
    expect(
      Array.from(hub.encodeMotorPowerMulti(hub.port2num['AB'], 50, -50) as any)
    ).toEqual([0x08, 0x00, 0x81, 0x10, 0x11, 0x02, 0x32, 0xce]);
  });

  it('writes the StartPower frame when motorPower is called', () => {
    hub.motorPower('A', 30);
    // writeValue is invoked synchronously by the write cue
    expect(characteristic.writeValue).toHaveBeenCalledTimes(1);
    const data = characteristic.writeValue.mock.calls[0][0];
    expect(Array.from(data as any)).toEqual([
      0x07, 0x00, 0x81, 0x00, 0x11, 0x01, 0x1e
    ]);
  });

  it('writes the dual StartPower frame when motorPowerMulti is called', () => {
    hub.motorPowerMulti(100, -100);
    expect(characteristic.writeValue).toHaveBeenCalledTimes(1);
    const data = characteristic.writeValue.mock.calls[0][0];
    expect(Array.from(data as any)).toEqual([
      0x08, 0x00, 0x81, 0x10, 0x11, 0x02, 0x64, 0x9c
    ]);
  });
});

describe('Hub port info messages', () => {
  let hub: Hub;
  let characteristic: ReturnType<typeof mockCharacteristic>;
  let portInfoEvents: any[];

  beforeEach(() => {
    characteristic = mockCharacteristic();
    hub = new Hub(
      characteristic as unknown as BluetoothRemoteGATTCharacteristic
    );
    hub.log = jest.fn();
    hub.logDebug = jest.fn();
    portInfoEvents = [];
    hub.emitter.on('portInfo', (info: any) => portInfoEvents.push(info));
  });

  it('reports the device type of an attached external servo motor', () => {
    // Port A (0x00), event 0x01 (attached), IO type 0x26
    // ("External Motor with Tacho" in the LWP doc, section 3.7.4)
    feedMessage(characteristic, [0x06, 0x00, 0x04, 0x00, 0x01, 0x26]);
    expect(hub.ports[0x00].deviceType).toBe('External Motor with Tacho');
    expect(portInfoEvents).toEqual([
      { port: 'A', deviceType: 'External Motor with Tacho' }
    ]);
  });

  it('reports the device type of the internal motors', () => {
    // IO type 0x27 ("Internal Motor with Tacho"): the built-in A/B motors
    feedMessage(characteristic, [0x06, 0x00, 0x04, 0x00, 0x01, 0x27]);
    expect(hub.ports[0x00].deviceType).toBe('Internal Motor with Tacho');
    expect(portInfoEvents).toEqual([
      { port: 'A', deviceType: 'Internal Motor with Tacho' }
    ]);
  });

  it('reports the device type of an attached plain power motor', () => {
    // Port C (0x02), IO type 0x01 ("Motor": no tacho)
    feedMessage(characteristic, [0x06, 0x00, 0x04, 0x02, 0x01, 0x01]);
    expect(hub.ports[0x02].deviceType).toBe('Motor');
    expect(portInfoEvents).toEqual([{ port: 'C', deviceType: 'Motor' }]);
  });

  it('reports community-documented device types', () => {
    // IO type 0x2e (Technic Large Linear Motor, sharpbrick/powered-up)
    feedMessage(characteristic, [0x06, 0x00, 0x04, 0x02, 0x01, 0x2e]);
    expect(hub.ports[0x02].deviceType).toBe('Technic Large Linear Motor');
  });

  it('decodes unknown device types to undefined', () => {
    feedMessage(characteristic, [0x06, 0x00, 0x04, 0x02, 0x01, 0x99]);
    expect(hub.ports[0x02].deviceType).toBeUndefined();
    expect(portInfoEvents).toEqual([{ port: 'C', deviceType: undefined }]);
  });

  it('reports group ports such as AB', () => {
    // Port AB (0x10), event 0x02 (group), IO type 0x27, members A and B
    feedMessage(
      characteristic,
      [0x09, 0x00, 0x04, 0x10, 0x02, 0x27, 0x00, 0x00, 0x01]
    );
    expect(hub.ports[0x10].type).toBe('group');
    expect(hub.ports[0x10].members).toEqual([0x00, 0x01]);
    expect(portInfoEvents).toEqual([
      { port: 'AB', deviceType: 'Internal Motor with Tacho' }
    ]);
  });

  it('clears the device type when a device is detached', () => {
    feedMessage(characteristic, [0x06, 0x00, 0x04, 0x02, 0x01, 0x01]);
    // Event 0x00 (detached) on port C
    feedMessage(characteristic, [0x05, 0x00, 0x04, 0x02, 0x00]);
    expect(hub.ports[0x02]).toBeUndefined();
    expect(portInfoEvents).toEqual([
      { port: 'C', deviceType: 'Motor' },
      { port: 'C', deviceType: undefined }
    ]);
  });

  it('subscribes tacho motors but not plain power motors', () => {
    // External servo motor on A, plain power motor on C
    feedMessage(characteristic, [0x06, 0x00, 0x04, 0x00, 0x01, 0x26]);
    feedMessage(characteristic, [0x06, 0x00, 0x04, 0x02, 0x01, 0x01]);
    hub.subscribeAll();
    const frames = characteristic.writeValue.mock.calls.map(c =>
      Array.from(c[0] as any)
    );
    // Only port A gets a rotation subscription (option 2)
    expect(frames).toEqual([
      [0x0a, 0x00, 0x41, 0x00, 0x02, 0x01, 0x00, 0x00, 0x00, 0x01]
    ]);
  });

  it('parses rotation notifications from tacho motors', () => {
    feedMessage(characteristic, [0x06, 0x00, 0x04, 0x00, 0x01, 0x26]);
    const rotations: any[] = [];
    hub.emitter.on('rotation', (r: any) => rotations.push(r));
    // Sensor data (0x45) on port A with angle 90 (int32 LE at byte 4)
    feedMessage(
      characteristic,
      [0x08, 0x00, 0x45, 0x00, 0x5a, 0x00, 0x00, 0x00]
    );
    expect(rotations).toEqual([{ port: 'A', angle: 90 }]);
  });

  it('emits port-scoped color and distance for vision sensors', () => {
    // Vision sensor attached to port C
    feedMessage(characteristic, [0x06, 0x00, 0x04, 0x02, 0x01, 0x25]);
    const portColors: any[] = [];
    const portDistances: any[] = [];
    const colors: any[] = [];
    const distances: any[] = [];
    hub.emitter.on('portColor', (e: any) => portColors.push(e));
    hub.emitter.on('portDistance', (e: any) => portDistances.push(e));
    hub.emitter.on('color', (c: any) => colors.push(c));
    hub.emitter.on('distance', (d: any) => distances.push(d));
    // Sensor data on port C: color 3 (blue), data[5]=5 -> distance 20+5*18
    feedMessage(
      characteristic,
      [0x08, 0x00, 0x45, 0x02, 0x03, 0x05, 0x00, 0x00]
    );
    expect(portColors).toEqual([{ port: 'C', color: 'blue' }]);
    expect(portDistances).toEqual([{ port: 'C', distance: 110 }]);
    // The global events are kept for compatibility.
    expect(colors).toEqual(['blue']);
    expect(distances).toEqual([110]);
  });
});

describe('HubControl port device types', () => {
  it('exposes port device types in deviceInfo', async () => {
    const characteristic = mockCharacteristic();
    const hub = new HubAsync(
      characteristic as unknown as BluetoothRemoteGATTCharacteristic,
      {}
    );
    hub.log = jest.fn();
    hub.logDebug = jest.fn();

    // Port info reported before the connection is established:
    // external servo motor on A, plain power motor on C.
    feedMessage(characteristic, [0x06, 0x00, 0x04, 0x00, 0x01, 0x26]);
    feedMessage(characteristic, [0x06, 0x00, 0x04, 0x02, 0x01, 0x01]);

    const deviceInfo: any = {
      ports: {
        A: { action: '', value: 0 },
        B: { action: '', value: 0 },
        AB: { action: '', value: 0 },
        C: { action: '', value: 0 },
        D: { action: '', value: 0 },
        LED: { action: '', value: 0 }
      },
      tilt: { roll: 0, pitch: 0, yaw: 0 },
      distance: 0,
      rssi: 0,
      color: '',
      error: '',
      connected: false,
      ledColor: undefined,
      batteryLevel: undefined,
      identifier: '',
      primaryMACAddress: undefined
    };
    const control = new HubControl(deviceInfo, {} as any, {});
    await control.start(hub);

    // Initialized from the port info received before start().
    expect(deviceInfo.ports.A.deviceType).toBe('External Motor with Tacho');
    expect(deviceInfo.ports.C.deviceType).toBe('Motor');
    expect(deviceInfo.ports.B.deviceType).toBeUndefined();

    // Hot-plug: a vision sensor attached to port D after start().
    feedMessage(characteristic, [0x06, 0x00, 0x04, 0x03, 0x01, 0x25]);
    expect(deviceInfo.ports.D.deviceType).toBe('Vision Sensor');

    // Sensor data from the vision sensor on port D is stored per port.
    feedMessage(
      characteristic,
      [0x08, 0x00, 0x45, 0x03, 0x03, 0x05, 0x00, 0x00]
    );
    expect(deviceInfo.ports.D.distance).toBe(110);
    expect(deviceInfo.ports.D.color).toBe('blue');

    // Hot-unplug: the power motor is removed from port C.
    feedMessage(characteristic, [0x05, 0x00, 0x04, 0x02, 0x00]);
    expect(deviceInfo.ports.C.deviceType).toBeUndefined();
  });
});
