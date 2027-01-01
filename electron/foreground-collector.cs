using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

internal enum EDataFlow { eRender, eCapture, eAll }
internal enum ERole { eConsole, eMultimedia, eCommunications }
internal enum AudioSessionState { Inactive, Active, Expired }

[ComImport]
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IMMDeviceEnumerator
{
    // COM 接口按方法声明顺序调用。EnumAudioEndpoints 必须保留在第一个槽位，
    // 否则下方的 GetDefaultAudioEndpoint 会误调用 EnumAudioEndpoints。
    int EnumAudioEndpoints(EDataFlow dataFlow, uint stateMask, out IntPtr deviceCollection);
    int GetDefaultAudioEndpoint(EDataFlow dataFlow, ERole role, out IMMDevice device);
}

[ComImport]
[Guid("D666063F-1587-4E43-81F1-B948E807363F")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IMMDevice
{
    int Activate(ref Guid interfaceId, uint classContext, IntPtr activationParameters, [MarshalAs(UnmanagedType.IUnknown)] out object interfaceInstance);
}

[ComImport]
[Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IAudioSessionManager2
{
    int GetAudioSessionControl(IntPtr sessionGuid, uint streamFlags, IntPtr sessionControl);
    int GetSimpleAudioVolume(IntPtr sessionGuid, uint streamFlags, IntPtr audioVolume);
    int GetSessionEnumerator(out IAudioSessionEnumerator sessionEnumerator);
}

[ComImport]
[Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IAudioSessionEnumerator
{
    int GetCount(out int sessionCount);
    int GetSession(int sessionIndex, out IAudioSessionControl session);
}

[ComImport]
[Guid("F4B1A599-7266-4319-A8CA-E70ACB11E8CD")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IAudioSessionControl
{
    int GetState(out AudioSessionState state);
}

[ComImport]
[Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
internal class MMDeviceEnumerator { }

internal static class ForegroundCollector
{
    private const uint ProcessQueryLimitedInformation = 0x1000;
    private static readonly StringBuilder Title = new StringBuilder(501);
    private static readonly StringBuilder ImagePath = new StringBuilder(32768);

    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern int GetWindowTextW(IntPtr window, StringBuilder text, int capacity);

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr window, out uint processId);

    [DllImport("kernel32.dll")]
    private static extern IntPtr OpenProcess(uint access, bool inheritHandle, uint processId);

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern bool QueryFullProcessImageNameW(IntPtr process, uint flags, StringBuilder imagePath, ref uint capacity);

    [DllImport("kernel32.dll")]
    private static extern bool CloseHandle(IntPtr handle);

    private static void ReleaseComObject(object instance)
    {
        if (instance != null && Marshal.IsComObject(instance))
            Marshal.FinalReleaseComObject(instance);
    }

    private static bool HasActiveAudioSessions(IMMDeviceEnumerator enumerator, ERole role)
    {
        IMMDevice device = null;
        IAudioSessionManager2 manager = null;
        IAudioSessionEnumerator sessions = null;
        try
        {
            if (enumerator.GetDefaultAudioEndpoint(EDataFlow.eRender, role, out device) != 0 || device == null)
                return false;

            Guid interfaceId = typeof(IAudioSessionManager2).GUID;
            object managerObject;
            if (device.Activate(ref interfaceId, 23, IntPtr.Zero, out managerObject) != 0)
                return false;
            manager = (IAudioSessionManager2)managerObject;
            if (manager.GetSessionEnumerator(out sessions) != 0 || sessions == null)
                return false;

            int count;
            if (sessions.GetCount(out count) != 0) return false;
            for (int index = 0; index < count; index++)
            {
                IAudioSessionControl control = null;
                try
                {
                    AudioSessionState state;
                    if (sessions.GetSession(index, out control) == 0 && control != null
                        && control.GetState(out state) == 0 && state == AudioSessionState.Active)
                        return true;
                }
                finally
                {
                    ReleaseComObject(control);
                }
            }
        }
        catch { }
        finally
        {
            ReleaseComObject(sessions);
            ReleaseComObject(manager);
            ReleaseComObject(device);
        }
        return false;
    }

    private static bool IsAudioPlaying()
    {
        IMMDeviceEnumerator enumerator = null;
        try
        {
            enumerator = (IMMDeviceEnumerator)new MMDeviceEnumerator();
            return HasActiveAudioSessions(enumerator, ERole.eMultimedia)
                || HasActiveAudioSessions(enumerator, ERole.eCommunications);
        }
        catch
        {
            return false;
        }
        finally
        {
            ReleaseComObject(enumerator);
        }
    }

    private static string ReadSample(bool includeAudio)
    {
        IntPtr window = GetForegroundWindow();
        uint processId;
        if (window == IntPtr.Zero || GetWindowThreadProcessId(window, out processId) == 0)
            return "-";

        string processName = "Unknown";
        IntPtr process = OpenProcess(ProcessQueryLimitedInformation, false, processId);
        if (process != IntPtr.Zero)
        {
            try
            {
                uint capacity = (uint)ImagePath.Capacity;
                ImagePath.Clear();
                if (QueryFullProcessImageNameW(process, 0, ImagePath, ref capacity))
                    processName = Path.GetFileNameWithoutExtension(ImagePath.ToString());
            }
            finally
            {
                CloseHandle(process);
            }
        }

        Title.Clear();
        GetWindowTextW(window, Title, Title.Capacity);
        if (Title.Length != 0 && char.IsHighSurrogate(Title[Title.Length - 1]))
            Title.Length--;

        uint currentProcessId;
        if (GetForegroundWindow() != window ||
            GetWindowThreadProcessId(window, out currentProcessId) == 0 ||
            currentProcessId != processId)
            return "-";

        string sample = processId + "\t" + Encode(processName) + "\t" + Encode(Title.ToString());
        return includeAudio ? sample + "\t" + (IsAudioPlaying() ? "1" : "0") : sample;
    }

    private static string Encode(string value)
    {
        return Convert.ToBase64String(Encoding.UTF8.GetBytes(value));
    }

    private static void Main()
    {
        string command;
        while ((command = Console.ReadLine()) != null)
        {
            if (command == "sample") Console.WriteLine(ReadSample(false));
            else if (command == "sample-audio") Console.WriteLine(ReadSample(true));
        }
    }
}
