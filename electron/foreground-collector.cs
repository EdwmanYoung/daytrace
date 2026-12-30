using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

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

    private static string ReadSample()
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

        return processId + "\t" + Encode(processName) + "\t" + Encode(Title.ToString());
    }

    private static string Encode(string value)
    {
        return Convert.ToBase64String(Encoding.UTF8.GetBytes(value));
    }

    private static void Main()
    {
        while (Console.ReadLine() == "sample")
            Console.WriteLine(ReadSample());
    }
}
