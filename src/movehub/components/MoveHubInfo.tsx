import React from 'react';
import { MoveHub } from '../moveHub';
import DeviceInfoCard from './DeviceInfoCard';
import Sensors from './Sensors';
import PortDeviceWidget from './PortDeviceWidget';
import { MotorPort } from './MotorControl';

const PORTS: MotorPort[] = ['A', 'B', 'C', 'D'];

/**
 * The Move Hub info cards shown by the notebook widget: sensors, device
 * information and one read-only card per port. Each port card shows the
 * name of the device type plugged in the port, and the current angle for
 * tacho motors only, without any controls operating the devices. The port
 * cards are stacked in a single column next to the device and sensors
 * cards.
 */
export default function MoveHubInfo({ moveHub }: { moveHub: MoveHub }) {
  return (
    <div className="jp-movehub-widget-view">
      <div className="dashboard">
        <div className="dashboard-row">
          <DeviceInfoCard device={moveHub} />
          <Sensors device={moveHub} />
          <div className="dashboard-ports">
            {PORTS.map(port => (
              <PortDeviceWidget
                key={port}
                device={moveHub}
                port={port}
                readOnly
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
