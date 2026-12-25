// Command-line adapter for the systemVolume.ts contract. Uses Windows Core Audio.
using System;
using System.Globalization;
using System.Runtime.InteropServices;

internal static class Volume
{
    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
    private class DeviceEnumerator { }

    // Preserve native vtable order, including unused methods.
    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"),
     InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IDeviceEnumerator
    {
        void EnumAudioEndpoints(int flow, uint mask, out IntPtr devices);
        void GetDefaultAudioEndpoint(int flow, int role, out IDevice device);
    }

    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"),
     InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IDevice
    {
        void Activate(ref Guid id, uint context, IntPtr options,
            [MarshalAs(UnmanagedType.Interface)] out IEndpointVolume endpoint);
    }

    [ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"),
     InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IEndpointVolume
    {
        void RegisterControlChangeNotify(IntPtr callback);
        void UnregisterControlChangeNotify(IntPtr callback);
        void GetChannelCount(out uint channels);
        void SetMasterVolumeLevel(float db, IntPtr context);
        void SetMasterVolumeLevelScalar(float value, IntPtr context);
        void GetMasterVolumeLevel(out float db);
        void GetMasterVolumeLevelScalar(out float value);
        void SetChannelVolumeLevel(uint channel, float db, IntPtr context);
        void SetChannelVolumeLevelScalar(uint channel, float value, IntPtr context);
        void GetChannelVolumeLevel(uint channel, out float db);
        void GetChannelVolumeLevelScalar(uint channel, out float value);
        void SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, IntPtr context);
        void GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
    }

    private static int Main(string[] args)
    {
        if (args.Length > 1) return 2;
        string command = args.Length == 0 ? null : args[0];
        int percent = 0;
        bool toggle = command == "mute" || command == "unmute";
        if (command != null && !toggle &&
            (!int.TryParse(command, NumberStyles.None, CultureInfo.InvariantCulture, out percent)
             || percent > 100)) return 2;

        try
        {
            IDevice device;
            var devices = (IDeviceEnumerator)new DeviceEnumerator();
            devices.GetDefaultAudioEndpoint(0, 1, out device); // eRender, eMultimedia
            IEndpointVolume endpoint;
            Guid id = typeof(IEndpointVolume).GUID;
            device.Activate(ref id, 23, IntPtr.Zero, out endpoint); // CLSCTX_ALL
            if (toggle) endpoint.SetMute(command == "mute", IntPtr.Zero);
            else if (command != null) endpoint.SetMasterVolumeLevelScalar(percent / 100f, IntPtr.Zero);

            float value;
            bool muted;
            endpoint.GetMasterVolumeLevelScalar(out value);
            endpoint.GetMute(out muted);
            Console.WriteLine("{0} {1}", (int)Math.Round(value * 100), muted ? 1 : 0);
            return 0;
        }
        catch (COMException) { return 1; } // No available playback endpoint
    }
}
