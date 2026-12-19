# Changelog

<!-- <START NEW CHANGELOG ENTRY> -->

## 0.5.0

- Add support for power motors and other device types, recognised through
  their device ID, with device-type-aware port widgets in both the dashboard
  and the notebook widget: each port card shows the name of the device
  plugged in, and the angle readout is shown for tacho motors only (#41)
- Remove the yaw readout from the tilt sensor card: the Move Hub tilt sensor
  is accelerometer-based and cannot observe yaw (rotation around the gravity
  axis); the sensor is now subscribed in 2-axis angle mode and only roll and
  pitch are reported (#42)
- Add a dashboard for the R2D2 build (#38)
- Update the style of the buttons of the Telecommand component (#39)
- Update the introduction notebook (#36), add an environment file for
  notebook.link (#37) and a notebook.link badge

<!-- <END NEW CHANGELOG ENTRY> -->
