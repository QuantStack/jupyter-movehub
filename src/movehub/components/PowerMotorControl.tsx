import React from 'react';
import { useEffect, useState } from 'react';
import { Poll } from '@lumino/polling';
import { DeviceInfo } from '../movehub-control/types';
import { defaultDeviceInfo, MoveHub } from '../moveHub';
import { MotorPort } from './MotorControl';

export interface IPowerMotorControlProps {
  device: MoveHub;
  port: MotorPort;
  deviceType: string;
  /**
   * Display the card without the power controls. Power motors have no
   * rotation sensor, so there is no angle to show: only the device type
   * name is displayed.
   */
  readOnly?: boolean;
}

/**
 * Control card for plain power motors (IO types 'Motor' and 'System Train
 * Motor'). These have no rotation sensor, so the suited command is an
 * unregulated power (PWM) command: the motor runs at the given power until
 * a new command is sent.
 */
export default function PowerMotorControl({
  device,
  port,
  deviceType,
  readOnly = false
}: IPowerMotorControlProps) {
  const [deviceState, setDeviceState] = useState<DeviceInfo>(defaultDeviceInfo);
  const [power, setPower] = useState<string>('100');
  const [running, setRunning] = useState(false);

  useEffect(() => {
    const poll = new Poll({
      auto: true,
      name: `power-motor-${port}-polling`,
      factory: async () => {
        setDeviceState({ ...device.deviceInfo });
      },
      frequency: {
        interval: 200,
        backoff: true
      },
      standby: 'when-hidden'
    });

    poll.start();

    return () => {
      poll.stop();
    };
  }, [device.deviceInfo, port]);

  const connected = deviceState.connected === true;

  const sendPower = async (powerValue: number) => {
    setRunning(true);
    try {
      await device.motorPowerAsync(port, powerValue);
    } catch (e) {
      console.error(`Motor ${port} power command failed:`, e);
    } finally {
      setRunning(false);
    }
  };

  const handleStart = () => {
    const powerValue = parseInt(power, 10);
    if (Number.isNaN(powerValue) || powerValue < -100 || powerValue > 100) {
      console.error(`Invalid power for port ${port}: ${power}`);
      return;
    }
    void sendPower(powerValue);
  };

  const handleStop = () => {
    void sendPower(0);
  };

  const powerId = `power-motor-power-${port}`;
  const runOnEnter = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleStart();
    }
  };

  return (
    <section className="dashboard-card">
      <h2 className="dashboard-card-title">Port {port}</h2>
      <div className="dashboard-card-subtitle">{deviceType}</div>
      {!readOnly && (
        <section className="motor-control">
          <div className="motor-control-grid">
            <div className="motor-control-field">
              <label htmlFor={powerId} className="motor-control-field-label">
                Power
              </label>
              <div className="motor-control-input">
                <input
                  id={powerId}
                  type="number"
                  min={-100}
                  max={100}
                  value={power}
                  onChange={e => setPower(e.target.value)}
                  onKeyDown={runOnEnter}
                />
                <span>%</span>
              </div>
            </div>
            <button
              type="button"
              className="motor-control-validation-button jp-mod-styled jp-mod-accept"
              onClick={handleStart}
              disabled={!connected || running}
            >
              Start
            </button>
            <button
              type="button"
              className="motor-control-validation-button jp-mod-styled jp-mod-warn"
              onClick={handleStop}
              disabled={!connected || running}
            >
              Stop
            </button>
          </div>
        </section>
      )}
    </section>
  );
}
