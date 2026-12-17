using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;
using System.Web.Script.Serialization;

internal static class MischiefCursorTug {
    [StructLayout(LayoutKind.Sequential)]
    private struct POINT {
        public int X, Y;
    }

    [DllImport("user32.dll")] private static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] private static extern bool SetProcessDpiAwarenessContext(IntPtr value);
    [DllImport("shcore.dll")] private static extern int SetProcessDpiAwareness(int awareness);
    [DllImport("user32.dll")] private static extern bool GetCursorPos(out POINT lpPoint);
    [DllImport("user32.dll")] private static extern bool SetCursorPos(int X, int Y);

    private static readonly JavaScriptSerializer Json = new JavaScriptSerializer();
    private static volatile bool running = true;

    private static void EnableDpiAwareness() {
        try { if (SetProcessDpiAwarenessContext(new IntPtr(-4))) return; } catch { }
        try { if (SetProcessDpiAwareness(2) == 0) return; } catch { }
        try { SetProcessDPIAware(); } catch { }
    }

    private static void Emit(string type, int x, int y) {
        var d = new Dictionary<string, object>();
        d["type"] = type;
        d["x"] = x;
        d["y"] = y;
        Console.Out.WriteLine(Json.Serialize(d));
        Console.Out.Flush();
    }

    public static int Main(string[] args) {
        EnableDpiAwareness();
        int parentPid = 0;
        for (int i = 0; i < args.Length - 1; i++) {
            if (args[i] == "--parent-pid") {
                int.TryParse(args[i + 1], out parentPid);
            }
        }
        Process parentProc = null;
        if (parentPid > 0) {
            try { parentProc = Process.GetProcessById(parentPid); } catch { return 0; }
        }

        var watcher = new Thread(delegate () {
            while (running) {
                if (parentProc != null) {
                    try {
                        if (parentProc.HasExited) {
                            running = false;
                            Environment.Exit(0);
                        }
                    } catch {
                        running = false;
                        Environment.Exit(0);
                    }
                }
                Thread.Sleep(250);
            }
        });
        watcher.IsBackground = true;
        watcher.Start();

        try {
            string line;
            while (running && (line = Console.In.ReadLine()) != null) {
                if (string.IsNullOrWhiteSpace(line)) continue;
                try {
                    var obj = Json.DeserializeObject(line) as Dictionary<string, object>;
                    if (obj == null || !obj.ContainsKey("cmd")) continue;
                    string cmd = Convert.ToString(obj["cmd"]);
                    if (cmd == "quit") {
                        running = false;
                        break;
                    } else if (cmd == "tug") {
                        int tx = obj.ContainsKey("x") ? Convert.ToInt32(obj["x"]) : 0;
                        int ty = obj.ContainsKey("y") ? Convert.ToInt32(obj["y"]) : 0;
                        SetCursorPos(tx, ty);
                        POINT cur;
                        if (GetCursorPos(out cur)) {
                            Emit("tugged", cur.X, cur.Y);
                        }
                    }
                } catch { }
            }
        } catch { }
        running = false;
        return 0;
    }
}
