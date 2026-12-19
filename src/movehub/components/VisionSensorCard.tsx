import React from 'react';
import { useEffect, useState } from 'react';
import { Poll } from '@lumino/polling';
import { DeviceInfo } from '../movehub-control/types';
import { defaultDeviceInfo, MoveHub } from '../moveHub';
import { MotorPort } from './MotorControl';
import { MOVE_HUB_COLORS } from '../types';

const MAX_DISTANCE = 182;
const INFINITY = '\u221E';

export interface IVisionSensorCardProps {
  device: MoveHub;
  port: MotorPort;
  deviceType: string;
}

/**
 * Display card for a vision sensor (color & distance sensor) attached to a
 * port. Shows the device type and the values reported by the sensor on
 * this port, following the style of the Sensors card.
 */
export default function VisionSensorCard({
  device,
  port,
  deviceType
}: IVisionSensorCardProps) {
  const [deviceState, setDeviceState] = useState<DeviceInfo>(defaultDeviceInfo);

  useEffect(() => {
    const poll = new Poll({
      auto: true,
      name: `vision-sensor-${port}-polling`,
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

  const portInfo = deviceState.ports[port];
  const distance = portInfo?.distance;
  const color = portInfo?.color;
  const inRange = distance !== undefined && distance < MAX_DISTANCE;
  const distanceText = inRange ? String(distance) : INFINITY;
  const normalized = (color ?? '').toLowerCase().replace(/[\s_-]/g, '');
  const seen = MOVE_HUB_COLORS.find(
    color =>
      color.index !== 0 &&
      (color.id === normalized ||
        color.name.toLowerCase().replace(/\s/g, '') === normalized)
  );
  const distancePct =
    distance !== undefined ? Math.min(100, (distance / MAX_DISTANCE) * 100) : 0;

  return (
    <section className="dashboard-card">
      <h2 className="dashboard-card-title">Port {port}</h2>
      <div className="dashboard-card-subtitle">{deviceType}</div>
      <div className="tilt-sensor-row">
        <span className="dashboard-card-muted">Distance</span>
        <div className="distance-sensor-bar">
          <div style={{ width: `${distancePct}%` }} />
        </div>
        <span className="dashboard-card-text">
          {distanceText}
          {inRange && <span className="dashboard-card-muted"> mm</span>}
        </span>
      </div>

      <div className="color-sensor-row mod-spread">
        <div className="color-sensor">
          <div className="color-seen">
            <span className="dashboard-card-muted">{'Color seen'}</span>
            <span
              className={`color-chip ${seen ? '' : 'mod-empty'}`}
              style={seen ? { background: seen.hex } : undefined}
            />
            <span
              className={seen ? 'dashboard-card-text' : 'dashboard-card-muted'}
            >
              {seen ? seen.name : 'None detected'}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
