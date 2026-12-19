import React from 'react';
import { useEffect, useState } from 'react';
import { Poll } from '@lumino/polling';
import { DeviceInfo } from '../movehub-control/types';
import { defaultDeviceInfo, MoveHub } from '../moveHub';
import MotorControl, { MotorPort } from './MotorControl';
import PowerMotorControl from './PowerMotorControl';
import VisionSensorCard from './VisionSensorCard';
import { portWidgetKind } from './portWidgetKind';

export interface IPortDeviceWidgetProps {
  device: MoveHub;
  port: MotorPort;
  /**
   * Display the port card without the controls operating the device: the
   * current angle is shown for tacho motors only, and the device type name
   * for every port. Used by the notebook widget view.
   */
  readOnly?: boolean;
}

/**
 * Port card whose content corresponds to the device type reported by the
 * hub for this port: an angle control card for tacho (servo) motors, a
 * power control card for plain power motors, a display card for vision
 * sensors, and a generic card for other or undetected devices.
 */
export default function PortDeviceWidget({
  device,
  port,
  readOnly = false
}: IPortDeviceWidgetProps) {
  const [deviceState, setDeviceState] = useState<DeviceInfo>(defaultDeviceInfo);

  useEffect(() => {
    const poll = new Poll({
      auto: true,
      name: `port-device-${port}-polling`,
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

  const deviceType = deviceState.ports[port]?.deviceType;
  const kind = portWidgetKind(deviceType);

  switch (kind) {
    case 'tacho-motor':
      return (
        <MotorControl
          device={device}
          port={port}
          deviceType={deviceType ?? ''}
          readOnly={readOnly}
        />
      );
    case 'power-motor':
      return (
        <PowerMotorControl
          device={device}
          port={port}
          deviceType={deviceType ?? ''}
          readOnly={readOnly}
        />
      );
    case 'vision-sensor':
      return (
        <VisionSensorCard
          device={device}
          port={port}
          deviceType={deviceType ?? ''}
        />
      );
    default:
      return (
        <section className="dashboard-card">
          <h2 className="dashboard-card-title">Port {port}</h2>
          <div className="dashboard-card-subtitle">
            {deviceType ?? 'No device detected'}
          </div>
          <div className="dashboard-card-muted">
            {deviceType
              ? 'No widget available for this device type yet.'
              : 'Plug a device into this port to see its controls here.'}
          </div>
        </section>
      );
  }
}
