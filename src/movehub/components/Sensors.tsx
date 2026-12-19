import React from 'react';
import { useEffect, useState } from 'react';
import { DeviceInfo } from '../movehub-control/types';
import { defaultDeviceInfo } from '../moveHub';
import { Poll } from '@lumino/polling';
import { IMoveHubPanelProps } from './MoveHubPanel';

function PitchRowYaw({
  label,
  value,
  range
}: {
  label: string;
  value?: number;
  range: number;
}) {
  const v = value ?? 0;
  const clamped = Math.max(-range, Math.min(range, v));
  const pos = ((clamped + range) / (2 * range)) * 100;
  return (
    <div className="tilt-sensor-row">
      <span className="dashboard-card-muted">{label}</span>
      <div
        className="tilt-track"
        role="meter"
        aria-label={label}
        aria-valuemin={-range}
        aria-valuemax={range}
        aria-valuenow={v}
      >
        <div className="tilt-center" />
        <div
          className="tilt-thumb"
          style={{ left: `calc(${pos.toFixed(1)}% - 2px)` }}
        />
      </div>
      <span className="dashboard-card-text">
        {value !== undefined ? `${value}°` : '—'}
      </span>
    </div>
  );
}

/**
 * The built-in sensors of the Move Hub. Color and distance sensors are not
 * shown here: they can be attached to any port (several at once), so each
 * of them gets its own port card (see VisionSensorCard).
 *
 * Only roll and pitch are displayed: the tilt sensor is accelerometer-based
 * and cannot observe yaw (rotation around the gravity axis).
 */
export default function Sensors({ device }: IMoveHubPanelProps) {
  const [deviceState, setDeviceState] = useState<DeviceInfo>(defaultDeviceInfo);

  useEffect(() => {
    const poll = new Poll({
      auto: true,
      name: 'device-status-polling',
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
  }, [device.deviceInfo]);
  const { tilt } = deviceState;
  return (
    <section className="dashboard-card">
      <h2 className="dashboard-card-title">Sensors</h2>
      <div className="dashboard-card-subtitle">Tilt</div>
      <PitchRowYaw label="Roll" value={tilt?.roll} range={180} />
      <PitchRowYaw label="Pitch" value={tilt?.pitch} range={90} />
    </section>
  );
}
