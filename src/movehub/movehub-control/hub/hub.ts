/* Distributed under the terms of the Modified BSD License.

# This file comes from https://github.com/ttu/lego-boost-browser
#
# It is licensed under the following license:
#
# MIT License

Copyright (c) 2018 Tomi Tuhkanen

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/

import { EventEmitter } from '../helpers/eventEmitter';
import { Buffer } from '../helpers/buffer';
//import { IRawData } from "../types";

interface IRawData {
  [key: string]: number;
}

// IO Type IDs from the LEGO Wireless Protocol documentation (section
// 3.7.4 "IO Type ID") that the extension knows how to subscribe to or
// parse. All known types are exposed through `num2type`; only the ones
// listed here get subscriptions or sensor data parsing.
const IO_TYPE_RGB_LIGHT = 0x17;
const IO_TYPE_VISION_SENSOR = 0x25;
const IO_TYPE_EXTERNAL_TACHO_MOTOR = 0x26;
const IO_TYPE_INTERNAL_TACHO_MOTOR = 0x27;
const IO_TYPE_INTERNAL_TILT = 0x28;

type Port = 'A' | 'B' | 'C' | 'D' | 'AB' | 'LED' | 'TILT';

export type LedColor =
  | 'off'
  | 'pink'
  | 'purple'
  | 'blue'
  | 'lightblue'
  | 'cyan'
  | 'green'
  | 'yellow'
  | 'orange'
  | 'red'
  | 'white';

/* For details, please visit : https://lego.github.io/lego-ble-wireless-protocol-docs/
/* Example of hub properties message
/* The message header is always 3 bytes long */
/* byte 0 : message length */
/* byte 1 : is almost always zero */
/* byte 2 : message type ( for instance hub properties is 0x01) */
/* byte 3 : property reference ( for instance battery property is 0x06) */
/* byte 4 : property operation ( for instance update is 0x06) */
/* byte 5 and more : payload
 */

export class Hub {
  emitter: EventEmitter<any> = new EventEmitter<any>();
  characteristic: BluetoothRemoteGATTCharacteristic;
  log: (message?: any, ...optionalParams: any[]) => void;
  logDebug: (message?: any, ...optionalParams: any[]) => void;
  autoSubscribe: boolean = true;
  ports: { [key: string]: any };
  num2type: { [key: number]: string };
  port2num: { [key in Port]: number };
  num2port: { [key: number]: string };
  num2action: { [key: number]: string };
  num2color: { [key: number]: string };
  ledColors: LedColor[];
  portInfoTimeout: ReturnType<typeof setTimeout> | undefined;
  noReconnect: boolean;
  connected: boolean;
  rssi: number;
  reconnect: boolean;
  batteryLevel: number | undefined;
  primaryMACAddress: string | undefined;
  writeCue: any = [];
  isWriting: boolean = false;

  private emit(type: string, data: any = null) {
    this.emitter.emit(type, data);
  }

  constructor(characteristic: BluetoothRemoteGATTCharacteristic) {
    this.characteristic = characteristic;
    this.log = console.log;
    this.autoSubscribe = true;
    this.ports = {};
    // IO Type IDs and their descriptions from the LEGO Wireless Protocol
    // documentation (section 3.7.4 "IO Type ID"). The official list is
    // marked "not guaranteed up to date", so it is extended with the
    // community-documented types from the sharpbrick/powered-up
    // DeviceType enum. Unknown IDs decode to undefined.
    this.num2type = {
      // Official descriptions (LWP doc, section 3.7.4):
      0x0001: 'Motor',
      0x0002: 'System Train Motor',
      0x0005: 'Button',
      0x0014: 'Voltage',
      0x0015: 'Current',
      0x0016: 'Piezo Tone (Sound)',
      0x0017: 'RGB Light',
      0x0022: 'External Tilt Sensor',
      0x0023: 'Motion Sensor',
      0x0025: 'Vision Sensor',
      0x0026: 'External Motor with Tacho',
      0x0027: 'Internal Motor with Tacho',
      0x0028: 'Internal Tilt',
      // Community-documented types (sharpbrick/powered-up):
      0x0008: 'LED Light',
      0x0029: 'Duplo Train Base Motor',
      0x002a: 'Duplo Train Base Speaker',
      0x002b: 'Duplo Train Base Color Sensor',
      0x002c: 'Duplo Train Base Speedometer',
      0x002e: 'Technic Large Linear Motor',
      0x002f: 'Technic XLarge Linear Motor',
      0x0030: 'Technic Medium Angular Motor',
      0x0031: 'Technic Large Angular Motor',
      0x0036: 'Technic Medium Hub Gesture Sensor',
      0x0037: 'Remote Control Button',
      0x0038: 'Remote Control Rssi',
      0x0039: 'Technic Medium Hub Accelerometer',
      0x003a: 'Technic Medium Hub Gyro Sensor',
      0x003b: 'Technic Medium Hub Tilt Sensor',
      0x003c: 'Technic Medium Hub Temperature Sensor',
      0x003d: 'Technic Color Sensor',
      0x003e: 'Technic Distance Sensor',
      0x003f: 'Technic Force Sensor',
      0x0046: 'Mario Hub Debug',
      0x0047: 'Mario Hub Accelerometer',
      0x0049: 'Mario Hub Tag Sensor',
      0x004a: 'Mario Hub Pants',
      0x004b: 'Technic Medium Angular Motor Grey',
      0x004c: 'Technic Large Angular Motor Grey'
    };
    this.port2num = {
      A: 0x00,
      B: 0x01,
      C: 0x02,
      D: 0x03,
      AB: 0x10,
      LED: 0x32,
      TILT: 0x3a
    };
    this.num2port = Object.entries(this.port2num).reduce(
      (acc: any, [port, portNum]) => {
        acc[portNum] = port;
        return acc;
      },
      {}
    );
    this.num2action = {
      1: 'start',
      5: 'conflict',
      10: 'stop'
    };
    this.num2color = {
      0: 'black',
      3: 'blue',
      5: 'green',
      7: 'yellow',
      9: 'red',
      10: 'white'
    };
    this.ledColors = [
      'off',
      'pink',
      'purple',
      'blue',
      'lightblue',
      'cyan',
      'green',
      'yellow',
      'orange',
      'red',
      'white'
    ];

    this.addListeners();
  }

  private addListeners() {
    this.characteristic.addEventListener(
      'characteristicvaluechanged',
      event => {
        // https://googlechrome.github.io/samples/web-bluetooth/read-characteristic-value-changed.html
        // @ts-expect-error To be fixed
        const data = Buffer.from(event.target.value.buffer);
        this.parseMessage(data);
      }
    );

    setTimeout(() => {
      // Without timout missed first characteristicvaluechanged events
      this.characteristic.startNotifications();
    }, 1000);
  }

  private parseMessage(data: any) {
    switch (data[2]) {
      case 0x01: {
        /*Hub properties */
        if (data.length === 6 && data[3] === 0x06 && data[4] === 0x06) {
          /* hub property reference : battery 0x06*/
          this.batteryLevel = data[5];
          this.emit('batteryLevel', data[5]);
        }
        if (data.length === 11 && data[3] === 0x0d && data[4] === 0x06) {
          /* hub property reference : primary MAC address 0x0D*/
          const payload = data.slice(5, 11);
          let primaryMACAddress = '';
          payload.forEach((item: number, index: number) => {
            if (index !== payload.length - 1) {
              if (item < 10) {
                primaryMACAddress =
                  primaryMACAddress +
                  '0' +
                  item.toString(16).toUpperCase() +
                  ':';
              } else {
                primaryMACAddress =
                  primaryMACAddress + item.toString(16).toUpperCase() + ':';
              }
            } else {
              if (item < 10) {
                primaryMACAddress =
                  primaryMACAddress + '0' + item.toString(16).toUpperCase();
              } else {
                primaryMACAddress =
                  primaryMACAddress + item.toString(16).toUpperCase();
              }
            }
          });
          this.primaryMACAddress = primaryMACAddress;
        }
        break;
      }
      case 0x04: {
        clearTimeout(this.portInfoTimeout);
        this.portInfoTimeout = setTimeout(() => {
          /**
           * Fires when a connection to the Move Hub is established
           * @event Hub#connect
           */
          if (this.autoSubscribe) {
            this.subscribeAll();
          }

          if (!this.connected) {
            this.connected = true;
            this.emit('connect');
            this.enableBatteryUpdates();
            this.requestBatteryUpdates();
            this.enablePrimaryMACAddressUpdates();
            this.requestPrimaryMACAddressUpdates();
          }
        }, 1000);

        //this.log('Found: ' + this.num2type[data[5]]);
        //this.logDebug('Found', data);

        if (data[4] === 0x01) {
          this.ports[data[3]] = {
            type: 'port',
            deviceType: this.num2type[data[5]],
            deviceTypeNum: data[5]
          };
          this.emit('portInfo', {
            port: this.num2port[data[3]],
            deviceType: this.num2type[data[5]]
          });
        } else if (data[4] === 0x02) {
          this.ports[data[3]] = {
            type: 'group',
            deviceType: this.num2type[data[5]],
            deviceTypeNum: data[5],
            members: [data[7], data[8]]
          };
          this.emit('portInfo', {
            port: this.num2port[data[3]],
            deviceType: this.num2type[data[5]]
          });
        } else if (data[4] === 0x00) {
          // Device detached from the port: drop the cached port info so
          // the exposed device type does not go stale.
          delete this.ports[data[3]];
          this.emit('portInfo', {
            port: this.num2port[data[3]],
            deviceType: undefined
          });
        }
        break;
      }
      case 0x05: {
        /*this.log('Malformed message');
        this.log('<', data);*/
        break;
      }
      case 0x45: {
        this.parseSensor(data);
        break;
      }
      case 0x47: {
        // 0x47 subscription acknowledgements
        // https://github.com/JorgePe/BOOSTreveng/blob/master/Notifications.md
        break;
      }
      case 0x82: {
        /**
         * Fires on port changes
         * @event Hub#port
         * @param port {object}
         * @param port.port {string}
         * @param port.action {string}
         */
        this.emit('port', {
          port: this.num2port[data[3]],
          action: this.num2action[data[4]]
        });
        break;
      }

      default:
        this.log('unknown message type 0x' + data[2].toString(16));
        this.log('<', data);
    }
  }

  private parseSensor(data: any) {
    if (!this.ports[data[3]]) {
      // Notifications can arrive for unregistered ports (e.g. the built-in
      // tilt sensor reporting without a port info message); log them at
      // the debug level to avoid flooding the console.
      this.logDebug('parseSensor unknown port 0x' + data[3].toString(16));
      return;
    }
    switch (this.ports[data[3]].deviceTypeNum) {
      case IO_TYPE_VISION_SENSOR: {
        const port = this.num2port[data[3]];
        const color = this.num2color[data[4]];
        /**
         * @event Hub#color
         * @param color {string}
         */
        this.emit('color', color);
        // Port-scoped variant, so that several vision sensors can be
        // displayed independently (they can be attached to any port).
        this.emit('portColor', { port, color });
        // TODO: improve distance calculation!
        let distance: number;
        if (data[7] > 0 && data[5] < 2) {
          distance = Math.floor(20 - data[7] * 2.85);
        } else if (data[5] > 9) {
          distance = Infinity;
        } else {
          distance = Math.floor(20 + data[5] * 18);
        }
        /**
         * @event Hub#distance
         * @param distance {number} distance in millimeters
         */
        this.emit('distance', distance);
        this.emit('portDistance', { port, distance });
        break;
      }
      case IO_TYPE_INTERNAL_TILT: {
        // Mode 0 (2-axis angle) reports roll and pitch in degrees as two
        // signed bytes. The Move Hub tilt sensor is accelerometer-based:
        // rotation around the gravity axis (yaw) is not observable, so no
        // yaw is parsed or reported.
        const roll = data.readInt8(4);
        const pitch = data.readInt8(5);

        /**
         * @event Hub#tilt
         * @param tilt {object}
         * @param tilt.roll {number}
         * @param tilt.pitch {number}
         */
        this.emit('tilt', { roll, pitch });
        break;
      }
      case IO_TYPE_EXTERNAL_TACHO_MOTOR:
      case IO_TYPE_INTERNAL_TACHO_MOTOR: {
        const angle = data.readInt32LE(4);

        /**
         * @event Hub#rotation
         * @param rotation {object}
         * @param rotation.port {string}
         * @param rotation.angle
         */
        this.emit('rotation', {
          port: this.num2port[data[3]],
          angle
        });
        break;
      }
      default:
        this.log(
          'unknown sensor type 0x' + data[3].toString(16),
          data[3],
          this.ports[data[3]].deviceType
        );
    }
  }

  /**
   * Set Move Hub as disconnected
   * @method Hub#setDisconnected
   */
  setDisconnected() {
    // TODO: Should get this from some notification?
    this.connected = false;
    this.noReconnect = true;
    this.writeCue = [];
  }

  /**
   * Run a motor for specific time
   * @param {string|number} port possible string values: `A`, `B`, `AB`, `C`, `D`.
   * @param {number} seconds
   * @param {number} [dutyCycle=100] motor power percentage from `-100` to `100`. If a negative value is given rotation
   * is counterclockwise.
   * @param {function} [callback]
   */
  motorTime(
    port: string | number,
    seconds: number,
    dutyCycle: number,
    callback?: () => void
  ) {
    if (typeof dutyCycle === 'function') {
      callback = dutyCycle;
      dutyCycle = 100;
    }
    const portNum =
      typeof port === 'string' ? this.port2num[port as Port] : port;
    this.write(this.encodeMotorTime(portNum, seconds, dutyCycle), callback);
  }

  /**
   * Run both motors (A and B) for specific time
   * @param {number} seconds
   * @param {number} dutyCycleA motor power percentage from `-100` to `100`. If a negative value is given rotation
   * is counterclockwise.
   * @param {number} dutyCycleB motor power percentage from `-100` to `100`. If a negative value is given rotation
   * is counterclockwise.
   * @param {function} callback
   */
  motorTimeMulti(
    seconds: number,
    dutyCycleA: number,
    dutyCycleB: number,
    callback?: () => void
  ) {
    this.write(
      this.encodeMotorTimeMulti(
        this.port2num['AB'],
        seconds,
        dutyCycleA,
        dutyCycleB
      ),
      callback
    );
  }

  /**
   * Turn a motor by specific angle
   * @param {string|number} port possible string values: `A`, `B`, `AB`, `C`, `D`.
   * @param {number} angle - degrees to turn from `0` to `2147483647`
   * @param {number} [dutyCycle=100] motor power percentage from `-100` to `100`. If a negative value is given
   * rotation is counterclockwise.
   * @param {function} [callback]
   */
  motorAngle(
    port: string | number,
    angle: number,
    dutyCycle: number,
    callback?: () => void
  ) {
    if (typeof dutyCycle === 'function') {
      callback = dutyCycle;
      dutyCycle = 100;
    }
    const portNum =
      typeof port === 'string' ? this.port2num[port as Port] : port;
    this.write(this.encodeMotorAngle(portNum, angle, dutyCycle), callback);
  }

  /**
   * Turn both motors (A and B) by specific angle
   * @param {number} angle degrees to turn from `0` to `2147483647`
   * @param {number} dutyCycleA motor power percentage from `-100` to `100`. If a negative value is given
   * rotation is counterclockwise.
   * @param {number} dutyCycleB motor power percentage from `-100` to `100`. If a negative value is given
   * rotation is counterclockwise.
   * @param {function} callback
   */
  motorAngleMulti(
    angle: number,
    dutyCycleA: number,
    dutyCycleB: number,
    callback?: () => void
  ) {
    this.write(
      this.encodeMotorAngleMulti(
        this.port2num['AB'],
        angle,
        dutyCycleA,
        dutyCycleB
      ),
      callback
    );
  }

  /**
   * Send raw data
   * @param {object} raw raw data
   * @param {function} callback
   */
  rawCommand(raw: IRawData, callback?: () => void) {
    // @ts-expect-error To be fixed
    const buf = Buffer.from([
      0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00
    ]);

    for (const idx in raw) {
      buf.writeIntLE(raw[idx], idx);
    }

    this.write(buf, callback);
  }

  /**
   * Start a motor at a given power (unregulated PWM).
   *
   * Works on any motor: on plain power motors (IO types `Motor` and
   * `System Train Motor`, no rotation sensor) this is the only command
   * they accept; on servo motors (IO types `External Motor with Tacho`
   * and `Internal Motor with Tacho`) it bypasses the speed and position
   * regulation of `motorTime`/`motorAngle` and drives the motor with a
   * raw PWM duty cycle. The motor keeps running at the given power until
   * a new command is sent on the port.
   *
   * Implements the StartPower sub-command (0x01) of the output command
   * (0x81) of the LEGO Wireless Protocol: the payload is a single signed
   * byte, the PWM duty cycle. 0 floats the motor (coast stop).
   *
   * @param {string|number} port possible string values: `A`, `B`, `AB`, `C`, `D`.
   * @param {number} power motor power percentage from `-100` to `100`. If a negative value is given
   * rotation is counterclockwise. 0 stops the motor (float).
   * @param {function} [callback]
   */
  motorPower(port: string | number, power: number, callback?: () => void) {
    const portNum =
      typeof port === 'string' ? this.port2num[port as Port] : port;
    this.write(this.encodeMotorPower(portNum, power), callback);
  }

  /**
   * Start both built-in motors (A and B) at given powers (unregulated PWM).
   *
   * Sends a single command to the joint `AB` port so both motors start
   * synchronously. Also valid on the built-in servo motors: the power
   * command bypasses their speed and position regulation.
   *
   * Implements the dual StartPower sub-command (0x02) of the output command
   * (0x81), sent to the joint `AB` port.
   *
   * @param {number} powerA motor power percentage from `-100` to `100`.
   * @param {number} powerB motor power percentage from `-100` to `100`.
   * @param {function} [callback]
   */
  motorPowerMulti(powerA: number, powerB: number, callback?: () => void) {
    this.write(
      this.encodeMotorPowerMulti(this.port2num['AB'], powerA, powerB),
      callback
    );
  }

  /**
   * @deprecated use {@link Hub#motorPower} instead.
   */
  motorPowerCommand(port: any, power: number) {
    this.motorPower(port, power);
  }

  // StartPower (Power): [len, 0x00, 0x81, port, 0x11, 0x01, power]
  encodeMotorPower(port: string | number, power = 100) {
    const portNum =
      typeof port === 'string' ? this.port2num[port as Port] : port;
    // @ts-expect-error To be fixed
    const buf = Buffer.from([0x07, 0x00, 0x81, portNum, 0x11, 0x01, 0x00]);
    buf.writeInt8(power, 6);
    return buf;
  }

  // StartPower (Power1, Power2): [len, 0x00, 0x81, port, 0x11, 0x02, power1, power2]
  encodeMotorPowerMulti(port: number, powerA = 100, powerB = 100) {
    // @ts-expect-error To be fixed
    const buf = Buffer.from([0x08, 0x00, 0x81, port, 0x11, 0x02, 0x00, 0x00]);
    buf.writeInt8(powerA, 6);
    buf.writeInt8(powerB, 7);
    return buf;
  }

  //0x0C, 0x00, 0x81, port, 0x11, 0x09, 0x00, 0x00, 0x00, 0x64, 0x7F, 0x03

  /**
   * Control the LED on the Move Hub
   * @method Hub#led
   * @param {boolean|number|string} color
   * If set to boolean `false` the LED is switched off, if set to `true` the LED will be white.
   * Possible string values: `off`, `pink`, `purple`, `blue`, `lightblue`, `cyan`, `green`, `yellow`, `orange`, `red`,
   * `white`
   * @param {function} [callback]
   */
  led(color: string | number | boolean, callback?: () => void) {
    this.write(this.encodeLed(color), callback);
  }

  /**
   * Subscribe for sensor notifications
   * @param {string|number} port - e.g. call `.subscribe('C')` if you have your distance/color sensor on port C.
   * @param {number} [option=0] The port mode to subscribe to (byte 5 of the
   * Port Input Format Setup message): 0 for the tilt sensor 2-axis angle,
   * 2 for motor position, 8 for the vision sensor color & distance.
   * @param {function} [callback]
   */
  subscribe(port: string | number, option: number = 0, callback?: () => void) {
    if (typeof option === 'function') {
      // TODO: Why we have function check here?
      callback = option;
      option = 0x00;
    }
    const portNum =
      typeof port === 'string' ? this.port2num[port as Port] : port;
    this.write(
      // @ts-expect-error To be fixed
      Buffer.from([
        0x0a,
        0x00,
        0x41,
        portNum,
        option,
        0x01,
        0x00,
        0x00,
        0x00,
        0x01
      ]),
      callback
    );
  }

  /**
   * Unsubscribe from sensor notifications
   * @param {string|number} port
   * @param {number} [option=0] The port mode to unsubscribe from, see
   * `subscribe`.
   * @param {function} [callback]
   */
  unsubscribe(port: string | number, option: number = 0, callback: () => void) {
    if (typeof option === 'function') {
      callback = option;
      option = 0x00;
    }
    const portNum =
      typeof port === 'string' ? this.port2num[port as Port] : port;
    this.write(
      // @ts-expect-error To be fixed
      Buffer.from([
        0x0a,
        0x00,
        0x41,
        portNum,
        option,
        0x01,
        0x00,
        0x00,
        0x00,
        0x00
      ]),
      callback
    );
  }

  /**
   Enable hub battery 0x06, 0x00 0x01 0x06 0x02 0x01*/
  enableBatteryUpdates() {
    this.write(
      // @ts-expect-error To be fixed
      Buffer.from([
        0x06, 0x00, 0x01, 0x06, 0x02, 0x01
      ]) /* enable updates for the battery*/
    );
  }
  /**
 Request hub battery update 0x06, 0x00 0x01 0x06 0x05 0x01*/
  requestBatteryUpdates() {
    this.write(
      // @ts-expect-error To be fixed
      Buffer.from([
        0x06, 0x00, 0x01, 0x06, 0x05, 0x01
      ]) /* request update for the battery*/
    );
  }

  /**
   Enable hub battery 0x06, 0x00 0x01 0x06 0x02 0x01*/
  enablePrimaryMACAddressUpdates() {
    this.write(
      // @ts-expect-error To be fixed
      Buffer.from([
        0x06, 0x00, 0x01, 0x0d, 0x02, 0x01
      ]) /* enable updates for the primary MAC address*/
    );
  }
  /**
 Request hub battery update 0x06, 0x00 0x01 0x06 0x05 0x01*/
  requestPrimaryMACAddressUpdates() {
    this.write(
      // @ts-expect-error To be fixed
      Buffer.from([
        0x06, 0x00, 0x01, 0x0d, 0x05, 0x01
      ]) /* request update for the primary MAC address*/
    );
  }

  subscribeAll() {
    Object.entries(this.ports).forEach(([port, data]) => {
      switch (data.deviceTypeNum) {
        case IO_TYPE_VISION_SENSOR:
          this.subscribe(parseInt(port, 10), 8);
          break;
        case IO_TYPE_INTERNAL_TILT:
          // Mode 0: 2-axis angle (roll and pitch in degrees). The Move Hub
          // tilt sensor cannot report yaw (rotation around the gravity
          // axis is not observable from an accelerometer).
          this.subscribe(parseInt(port, 10), 0);
          break;
        case IO_TYPE_EXTERNAL_TACHO_MOTOR:
        case IO_TYPE_INTERNAL_TACHO_MOTOR:
        case IO_TYPE_RGB_LIGHT:
          this.subscribe(parseInt(port, 10), 2);
          break;
        default:
          this.logDebug(`Port subscribtion not sent: ${port}`);
      }
    });
  }

  /**
   * Send data over BLE
   * @method Hub#write
   * @param {string|Buffer} data If a string is given it has to have hex bytes separated by spaces, e.g. `0a 01 c3 b2`
   * @param {function} callback
   */
  write(data: any, callback?: () => void) {
    if (typeof data === 'string') {
      const arr: any = [];
      data.split(' ').forEach(c => {
        arr.push(parseInt(c, 16));
      });
      // @ts-expect-error To be fixed
      data = Buffer.from(arr);
    }

    // Original implementation passed secondArg to define if response is waited
    this.writeCue.push({
      data,
      secondArg: true,
      callback
    });

    this.writeFromCue();
  }

  writeFromCue() {
    if (this.writeCue.length === 0 || this.isWriting) {
      return;
    }

    const el: any = this.writeCue.shift();
    this.logDebug('Writing to device', el);
    this.isWriting = true;
    this.characteristic
      .writeValue(el.data)
      .then(() => {
        this.isWriting = false;
        if (typeof el.callback === 'function') {
          el.callback();
        }
      })
      .catch(err => {
        this.isWriting = false;
        this.log(`Error while writing: ${el.data} - Error ${err.toString()}`);
        // TODO: Notify of failure
      })
      .finally(() => {
        this.writeFromCue();
      });
  }

  encodeMotorTimeMulti(
    port: number,
    seconds: number,
    dutyCycleA = 100,
    dutyCycleB = -100
  ) {
    // @ts-expect-error To be fixed
    const buf = Buffer.from([
      0x0d,
      0x00,
      0x81,
      port,
      0x11,
      0x0a,
      0x00,
      0x00,
      0x00,
      0x00,
      0x64,
      0x7f,
      0x03
    ]);
    buf.writeUInt16LE(seconds * 1000, 6);
    buf.writeInt8(dutyCycleA, 8);
    buf.writeInt8(dutyCycleB, 9);
    return buf;
  }

  encodeMotorTime(port: number, seconds: number, dutyCycle = 100) {
    // @ts-expect-error To be fixed
    const buf = Buffer.from([
      0x0c,
      0x00,
      0x81,
      port,
      0x11,
      0x09,
      0x00,
      0x00,
      0x00,
      0x64,
      0x7f,
      0x03
    ]);
    buf.writeUInt16LE(seconds * 1000, 6);
    buf.writeInt8(dutyCycle, 8);
    return buf;
  }

  encodeMotorAngleMulti(
    port: number,
    angle: number,
    dutyCycleA = 100,
    dutyCycleB = -100
  ) {
    // @ts-expect-error To be fixed
    const buf = Buffer.from([
      0x0f,
      0x00,
      0x81,
      port,
      0x11,
      0x0c,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x64,
      0x7f,
      0x03
    ]);
    buf.writeUInt32LE(angle, 6);
    buf.writeInt8(dutyCycleA, 10);
    buf.writeInt8(dutyCycleB, 11);
    return buf;
  }

  encodeMotorAngle(port: number, angle: number, dutyCycle = 100) {
    // @ts-expect-error To be fixed
    const buf = Buffer.from([
      0x0e,
      0x00,
      0x81,
      port,
      0x11,
      0x0b,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x64,
      0x7f,
      0x03
    ]);
    buf.writeUInt32LE(angle, 6);
    buf.writeInt8(dutyCycle, 10);
    return buf;
  }

  encodeLed(color: string | number | boolean) {
    if (typeof color === 'boolean') {
      color = color ? 'white' : 'off';
    }
    const colorNum =
      typeof color === 'string'
        ? this.ledColors.indexOf(color as LedColor)
        : color;
    // @ts-expect-error To be fixed
    return Buffer.from([0x08, 0x00, 0x81, 0x32, 0x11, 0x51, 0x00, colorNum]);
  }

  e(color: string | number | boolean) {
    if (typeof color === 'boolean') {
      color = color ? 'white' : 'off';
    }
    const colorNum =
      typeof color === 'string'
        ? this.ledColors.indexOf(color as LedColor)
        : color;
    // @ts-expect-error To be fixed
    return Buffer.from([0x08, 0x00, 0x81, 0x32, 0x11, 0x51, 0x00, colorNum]);
  }
}
