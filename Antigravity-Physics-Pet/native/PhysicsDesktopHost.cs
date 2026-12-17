using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

internal static class PhysicsDesktopHost {
    [StructLayout(LayoutKind.Sequential)]
    private struct RECT {
        public int Left, Top, Right, Bottom;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct POINT {
        public int X, Y;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct GUITHREADINFO {
        public int cbSize;
        public int flags;
        public IntPtr hwndActive;
        public IntPtr hwndFocus;
        public IntPtr hwndCapture;
        public IntPtr hwndMenuOwner;
        public IntPtr hwndMoveSize;
        public IntPtr hwndCaret;
        public RECT rcCaret;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct LASTINPUTINFO {
        public uint cbSize;
        public uint dwTime;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct MONITORINFOEX {
        public int cbSize;
        public RECT rcMonitor;
        public RECT rcWork;
        public uint dwFlags;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)]
        public string szDevice;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct PROCESSENTRY32 {
        public uint dwSize;
        public uint cntUsage;
        public uint th32ProcessID;
        public IntPtr th32DefaultHeapID;
        public uint th32ModuleID;
        public uint cntThreads;
        public uint th32ParentProcessID;
        public int pcPriClassBase;
        public uint dwFlags;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)]
        public string szExeFile;
    }

    private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
    private delegate bool MonitorEnumProc(IntPtr hMonitor, IntPtr hdcMonitor, ref RECT lprcMonitor, IntPtr dwData);

    [DllImport("user32.dll")] private static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] private static extern bool SetProcessDpiAwarenessContext(IntPtr value);
    [DllImport("shcore.dll")] private static extern int SetProcessDpiAwareness(int awareness);
    [DllImport("user32.dll")] private static extern bool EnumDisplayMonitors(IntPtr hdc, IntPtr lprcClip, MonitorEnumProc lpfnEnum, IntPtr dwData);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern bool GetMonitorInfo(IntPtr hMonitor, ref MONITORINFOEX lpmi);
    [DllImport("user32.dll")] private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
    [DllImport("user32.dll")] private static extern bool IsWindow(IntPtr hWnd);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll")] private static extern bool IsIconic(IntPtr hWnd);
    [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
    [DllImport("user32.dll")] private static extern bool ClientToScreen(IntPtr hWnd, ref POINT lpPoint);
    [DllImport("user32.dll")] private static extern bool GetCursorPos(out POINT lpPoint);
    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
    [DllImport("user32.dll")] private static extern bool GetGUIThreadInfo(uint idThread, ref GUITHREADINFO lpgui);
    [DllImport("user32.dll")] private static extern bool GetLastInputInfo(ref LASTINPUTINFO plii);
    [DllImport("user32.dll", EntryPoint = "GetWindowLong")] private static extern int GetWindowLong(IntPtr hWnd, int nIndex);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongPtr")] private static extern IntPtr GetWindowLongPtr(IntPtr hWnd, int nIndex);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);
    [DllImport("user32.dll")] private static extern IntPtr GetWindow(IntPtr hWnd, uint uCmd);
    [DllImport("user32.dll")] private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
    [DllImport("dwmapi.dll")] private static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out int pvAttribute, int cbAttribute);
    [DllImport("dwmapi.dll")] private static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out RECT pvAttribute, int cbAttribute);
    [DllImport("kernel32.dll", SetLastError = true)] private static extern IntPtr CreateToolhelp32Snapshot(uint dwFlags, uint th32ProcessID);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] private static extern bool Process32First(IntPtr hSnapshot, ref PROCESSENTRY32 lppe);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] private static extern bool Process32Next(IntPtr hSnapshot, ref PROCESSENTRY32 lppe);
    [DllImport("kernel32.dll")] private static extern bool CloseHandle(IntPtr hObject);

    private const int GWL_STYLE = -16;
    private const int GWL_EXSTYLE = -20;
    private const long WS_EX_TOOLWINDOW = 0x00000080L;
    private const long WS_EX_NOACTIVATE = 0x08000000L;
    private const int DWMWA_EXTENDED_FRAME_BOUNDS = 9;
    private const int DWMWA_CLOAKED = 14;
    private const uint SWP_NOSIZE = 0x0001;
    private const uint SWP_NOMOVE = 0x0002;
    private const uint SWP_NOACTIVATE = 0x0010;
    private static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);
    private const uint GW_OWNER = 4;

    private static readonly object EmitLock = new object();
    private static readonly Stopwatch Clock = Stopwatch.StartNew();
    private static readonly JavaScriptSerializer Json = new JavaScriptSerializer();

    private static volatile bool running = true;
    private static volatile bool isDragging = false;
    private static long overlayHwndVal = 0;
    private static long carrierHwndVal = 0;
    private static int parentPid = 0;
    private static int platformBusy = 0;
    private static int inputBusy = 0;

    private struct ScreenRect {
        public int Left, Top, Right, Bottom;
        public bool Primary;
    }

    private struct TopEdge {
        public long Id;
        public int X0, X1, Y;
    }

    private static void EnableDpiAwareness() {
        try {
            if (SetProcessDpiAwarenessContext(new IntPtr(-4))) return;
        } catch { }
        try {
            if (SetProcessDpiAwareness(2) == 0) return;
        } catch { }
        try { SetProcessDPIAware(); } catch { }
    }

    private static void EmitRaw(string jsonLine) {
        lock (EmitLock) {
            Console.Out.WriteLine(jsonLine);
            Console.Out.Flush();
        }
    }

    private static void EmitEvent(string type, Dictionary<string, object> payload) {
        payload["type"] = type;
        payload["t"] = Math.Round(Clock.Elapsed.TotalMilliseconds, 2);
        EmitRaw(Json.Serialize(payload));
    }

    private static long GetExStyle(IntPtr hwnd) {
        if (IntPtr.Size == 8) return GetWindowLongPtr(hwnd, GWL_EXSTYLE).ToInt64();
        return GetWindowLong(hwnd, GWL_EXSTYLE);
    }

    private static bool IsCloaked(IntPtr hwnd) {
        int cloaked = 0;
        return DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED, out cloaked, sizeof(int)) == 0 && cloaked != 0;
    }

    private static bool TryGetFrameRect(IntPtr hwnd, out RECT rect) {
        if (DwmGetWindowAttribute(hwnd, DWMWA_EXTENDED_FRAME_BOUNDS, out rect, Marshal.SizeOf(typeof(RECT))) == 0) {
            if (rect.Right > rect.Left && rect.Bottom > rect.Top) return true;
        }
        return GetWindowRect(hwnd, out rect) && rect.Right > rect.Left && rect.Bottom > rect.Top;
    }

    private static string WindowClass(IntPtr hwnd) {
        var sb = new StringBuilder(128);
        GetClassName(hwnd, sb, sb.Capacity);
        return sb.ToString();
    }

    private static bool IsShellOrOverlayWindow(IntPtr hwnd) {
        long hv = hwnd.ToInt64();
        if (overlayHwndVal != 0 && hv == overlayHwndVal) return true;
        string cls = WindowClass(hwnd);
        if (cls == "Shell_TrayWnd" || cls == "Shell_SecondaryTrayWnd" || cls == "Progman" || cls == "WorkerW" || cls == "Windows.UI.Core.CoreWindow") {
            return true;
        }
        return false;
    }

    private static List<ScreenRect> QueryScreens() {
        var list = new List<ScreenRect>();
        EnumDisplayMonitors(IntPtr.Zero, IntPtr.Zero, delegate (IntPtr hMon, IntPtr hdc, ref RECT r, IntPtr data) {
            var mi = new MONITORINFOEX();
            mi.cbSize = Marshal.SizeOf(typeof(MONITORINFOEX));
            if (GetMonitorInfo(hMon, ref mi)) {
                bool primary = (mi.dwFlags & 1) != 0;
                list.Add(new ScreenRect {
                    Left = mi.rcWork.Left,
                    Top = mi.rcWork.Top,
                    Right = mi.rcWork.Right,
                    Bottom = mi.rcWork.Bottom,
                    Primary = primary
                });
            }
            return true;
        }, IntPtr.Zero);
        if (list.Count == 0) {
            foreach (var s in Screen.AllScreens) {
                var w = s.WorkingArea;
                list.Add(new ScreenRect { Left = w.Left, Top = w.Top, Right = w.Right, Bottom = w.Bottom, Primary = s.Primary });
            }
        }
        return list;
    }

    private static string SerializeScreens(List<ScreenRect> list) {
        var arr = new List<Dictionary<string, object>>(list.Count);
        for (int i = 0; i < list.Count; i++) {
            var s = list[i];
            var d = new Dictionary<string, object>();
            d["left"] = s.Left;
            d["top"] = s.Top;
            d["right"] = s.Right;
            d["bottom"] = s.Bottom;
            d["primary"] = s.Primary;
            arr.Add(d);
        }
        return Json.Serialize(arr);
    }

    private static List<TopEdge> QueryPlatforms() {
        var coverers = new List<RECT>();
        var edges = new List<TopEdge>();
        EnumWindows(delegate (IntPtr hwnd, IntPtr lParam) {
            if (!IsWindowVisible(hwnd) || IsIconic(hwnd)) return true;
            if (IsShellOrOverlayWindow(hwnd)) return true;
            if (IsCloaked(hwnd)) return true;
            long ex = GetExStyle(hwnd);
            if ((ex & WS_EX_TOOLWINDOW) != 0) return true;
            RECT rc;
            if (!TryGetFrameRect(hwnd, out rc)) return true;
            int w = rc.Right - rc.Left;
            int h = rc.Bottom - rc.Top;
            if (w < 80 || h < 60) {
                coverers.Add(rc);
                return true;
            }
            // Subtract portions of rc's top edge occluded by higher-Z-order windows in coverers
            var segs = new List<int[]> { new int[] { rc.Left, rc.Right } };
            for (int c = 0; c < coverers.Count; c++) {
                var cr = coverers[c];
                if (cr.Top > rc.Top || cr.Bottom <= rc.Top + 1) continue;
                var next = new List<int[]>();
                for (int s = 0; s < segs.Count; s++) {
                    int a = segs[s][0];
                    int b = segs[s][1];
                    if (cr.Right <= a || cr.Left >= b) {
                        next.Add(segs[s]);
                    } else {
                        if (cr.Left > a) next.Add(new int[] { a, cr.Left });
                        if (cr.Right < b) next.Add(new int[] { cr.Right, b });
                    }
                }
                segs = next;
                if (segs.Count == 0) break;
            }
            for (int s = 0; s < segs.Count; s++) {
                if (segs[s][1] - segs[s][0] >= 60) {
                    edges.Add(new TopEdge { Id = hwnd.ToInt64(), X0 = segs[s][0], X1 = segs[s][1], Y = rc.Top });
                }
            }
            coverers.Add(rc);
            return true;
        }, IntPtr.Zero);
        return edges;
    }

    private static bool CheckDndFullscreen() {
        IntPtr fg = GetForegroundWindow();
        if (fg == IntPtr.Zero || !IsWindowVisible(fg) || IsIconic(fg)) return false;
        if (IsShellOrOverlayWindow(fg)) return false;
        RECT rc;
        if (!TryGetFrameRect(fg, out rc)) return false;
        bool full = false;
        EnumDisplayMonitors(IntPtr.Zero, IntPtr.Zero, delegate (IntPtr hMon, IntPtr hdc, ref RECT r, IntPtr data) {
            var mi = new MONITORINFOEX();
            mi.cbSize = Marshal.SizeOf(typeof(MONITORINFOEX));
            if (GetMonitorInfo(hMon, ref mi)) {
                var mr = mi.rcMonitor;
                if (rc.Left <= mr.Left + 2 && rc.Top <= mr.Top + 2 && rc.Right >= mr.Right - 2 && rc.Bottom >= mr.Bottom - 2) {
                    full = true;
                    return false;
                }
            }
            return true;
        }, IntPtr.Zero);
        return full;
    }

    private static readonly object CaretLock = new object();
    private static Dictionary<string, object> ProbeInputDirect() {
        IntPtr fg = GetForegroundWindow();
        if (fg == IntPtr.Zero || IsShellOrOverlayWindow(fg)) return null;
        uint dummyPid;
        uint tid = GetWindowThreadProcessId(fg, out dummyPid);
        if (tid == 0) return null;
        var gti = new GUITHREADINFO();
        gti.cbSize = Marshal.SizeOf(typeof(GUITHREADINFO));
        if (!GetGUIThreadInfo(tid, ref gti)) return null;

        if (gti.hwndCaret != IntPtr.Zero && IsWindow(gti.hwndCaret) && gti.rcCaret.Right > gti.rcCaret.Left && gti.rcCaret.Bottom > gti.rcCaret.Top) {
            var pt = new POINT { X = gti.rcCaret.Left, Y = gti.rcCaret.Top };
            if (ClientToScreen(gti.hwndCaret, ref pt)) {
                int w = gti.rcCaret.Right - gti.rcCaret.Left;
                int h = Math.Max(18, gti.rcCaret.Bottom - gti.rcCaret.Top);
                var z = new Dictionary<string, object>();
                z["left"] = pt.X - 40;
                z["top"] = pt.Y - 8;
                z["right"] = pt.X + Math.Max(140, w + 40);
                z["bottom"] = pt.Y + h + 8;
                return z;
            }
        }
        return null;
    }

    private static Dictionary<string, object> ProbeInputWithWatchdog(int timeoutMs) {
        Dictionary<string, object> res = null;
        var done = new ManualResetEventSlim(false);
        var worker = new Thread(delegate () {
            try { res = ProbeInputDirect(); } catch { res = null; }
            done.Set();
        });
        worker.IsBackground = true;
        worker.Start();
        if (!done.Wait(timeoutMs)) {
            return null;
        }
        return res;
    }

    private static int QueryIdleMs() {
        var lii = new LASTINPUTINFO();
        lii.cbSize = (uint)Marshal.SizeOf(typeof(LASTINPUTINFO));
        if (!GetLastInputInfo(ref lii)) return 0;
        unchecked {
            uint nowTick = (uint)Environment.TickCount;
            return (int)(nowTick - lii.dwTime);
        }
    }

    private static long FindWindowForPids(List<int> seedPids) {
        if (seedPids == null || seedPids.Count == 0) return 0;
        var parentOf = new Dictionary<uint, uint>();
        IntPtr snap = CreateToolhelp32Snapshot(2u, 0u); // TH32CS_SNAPPROCESS
        if (snap != IntPtr.Zero && snap != new IntPtr(-1)) {
            try {
                var pe = new PROCESSENTRY32();
                pe.dwSize = (uint)Marshal.SizeOf(typeof(PROCESSENTRY32));
                if (Process32First(snap, ref pe)) {
                    do {
                        parentOf[pe.th32ProcessID] = pe.th32ParentProcessID;
                    } while (Process32Next(snap, ref pe));
                }
            } finally {
                CloseHandle(snap);
            }
        }
        var targetPids = new HashSet<uint>();
        foreach (int p in seedPids) {
            if (p <= 0) continue;
            uint cur = (uint)p;
            for (int depth = 0; depth < 8 && cur > 0; depth++) {
                targetPids.Add(cur);
                if (!parentOf.TryGetValue(cur, out cur)) break;
            }
        }
        long found = 0;
        EnumWindows(delegate (IntPtr hwnd, IntPtr lp) {
            if (!IsWindowVisible(hwnd) || IsIconic(hwnd) || IsShellOrOverlayWindow(hwnd)) return true;
            uint pid;
            GetWindowThreadProcessId(hwnd, out pid);
            if (targetPids.Contains(pid) && GetWindow(hwnd, GW_OWNER) == IntPtr.Zero) {
                found = hwnd.ToInt64();
                return false;
            }
            return true;
        }, IntPtr.Zero);
        return found;
    }

    private static void ReadCommandsLoop() {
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
                    } else if (cmd == "set_overlay_hwnd") {
                        overlayHwndVal = obj.ContainsKey("hwnd") && obj["hwnd"] != null ? Convert.ToInt64(obj["hwnd"]) : 0;
                    } else if (cmd == "set_carrier") {
                        carrierHwndVal = obj.ContainsKey("id") && obj["id"] != null ? Convert.ToInt64(obj["id"]) : 0;
                    } else if (cmd == "set_dragging") {
                        isDragging = obj.ContainsKey("dragging") && obj["dragging"] != null && Convert.ToBoolean(obj["dragging"]);
                    } else if (cmd == "query_idle") {
                        var p = new Dictionary<string, object>();
                        p["idleMs"] = QueryIdleMs();
                        if (obj.ContainsKey("reqId")) p["reqId"] = obj["reqId"];
                        EmitEvent("idle", p);
                    } else if (cmd == "query_window_for_pids") {
                        var pids = new List<int>();
                        var rawList = obj.ContainsKey("pids") ? obj["pids"] as System.Collections.IEnumerable : null;
                        if (rawList != null) {
                            foreach (var item in rawList) {
                                try { pids.Add(Convert.ToInt32(item)); } catch { }
                            }
                        }
                        var p = new Dictionary<string, object>();
                        p["hwnd"] = FindWindowForPids(pids);
                        if (obj.ContainsKey("reqId")) p["reqId"] = obj["reqId"];
                        EmitEvent("pid_window", p);
                    } else if (cmd == "ping") {
                        EmitEvent("pong", new Dictionary<string, object>());
                    }
                } catch { }
            }
        } catch { }
        running = false;
    }

    public static int Main(string[] args) {
        EnableDpiAwareness();
        for (int i = 0; i < args.Length - 1; i++) {
            if (args[i] == "--parent-pid") {
                int.TryParse(args[i + 1], out parentPid);
            }
        }
        Process parentProc = null;
        if (parentPid > 0) {
            try { parentProc = Process.GetProcessById(parentPid); } catch { return 0; }
        }

        var cmdThread = new Thread(ReadCommandsLoop);
        cmdThread.IsBackground = true;
        cmdThread.Start();

        string lastScreensJson = "";
        string lastPlatformsJson = "";
        int lastCursorX = int.MinValue;
        int lastCursorY = int.MinValue;
        bool? lastDnd = null;
        string lastInputJson = "UNSET";

        long tick = 0;
        long lastPlatformMs = -1000;
        long lastDndMs = -1000;
        long lastScreenMs = -1000;
        long lastInputMs = -1000;
        long lastTopmostMs = -1000;
        long lastIdleMs = -1000;

        while (running) {
            if (parentProc != null) {
                try { if (parentProc.HasExited) break; } catch { break; }
            }
            long nowMs = Clock.ElapsedMilliseconds;

            // 1. Carrier window 125Hz tracking when pinned
            long ch = carrierHwndVal;
            if (ch != 0) {
                IntPtr chw = new IntPtr(ch);
                RECT rc;
                if (!IsWindow(chw) || !IsWindowVisible(chw) || IsIconic(chw) || IsCloaked(chw) || !TryGetFrameRect(chw, out rc)) {
                    var cp = new Dictionary<string, object>();
                    cp["id"] = ch;
                    cp["gone"] = true;
                    cp["left"] = 0;
                    cp["top"] = 0;
                    cp["right"] = 0;
                    EmitEvent("carrier", cp);
                    carrierHwndVal = 0;
                } else {
                    var cp = new Dictionary<string, object>();
                    cp["id"] = ch;
                    cp["gone"] = false;
                    cp["left"] = rc.Left;
                    cp["top"] = rc.Top;
                    cp["right"] = rc.Right;
                    EmitEvent("carrier", cp);
                }
            }

            // 2. Cursor position (~60-125Hz every tick for zero drag latency)
            POINT pt;
            if (GetCursorPos(out pt) && (pt.X != lastCursorX || pt.Y != lastCursorY)) {
                lastCursorX = pt.X;
                lastCursorY = pt.Y;
                var cp = new Dictionary<string, object>();
                cp["x"] = pt.X;
                cp["y"] = pt.Y;
                EmitEvent("cursor", cp);
            }

            // 3. Visible top edges (async 10Hz so DWM/EnumWindows never stalls cursor loop)
            if (nowMs - lastPlatformMs >= 100 && Interlocked.CompareExchange(ref platformBusy, 1, 0) == 0) {
                lastPlatformMs = nowMs;
                ThreadPool.QueueUserWorkItem(delegate {
                    try {
                        var edges = QueryPlatforms();
                        var arr = new List<Dictionary<string, object>>(edges.Count);
                        for (int i = 0; i < edges.Count; i++) {
                            var e = edges[i];
                            var d = new Dictionary<string, object>();
                            d["id"] = e.Id;
                            d["x0"] = e.X0;
                            d["x1"] = e.X1;
                            d["y"] = e.Y;
                            arr.Add(d);
                        }
                        string pJson = Json.Serialize(arr);
                        if (pJson != lastPlatformsJson) {
                            lastPlatformsJson = pJson;
                            var payload = new Dictionary<string, object>();
                            payload["platforms"] = arr;
                            EmitEvent("platforms", payload);
                        }
                    } catch { } finally {
                        Interlocked.Exchange(ref platformBusy, 0);
                    }
                });
            }

            // 4. Screens & taskbar workArea (2Hz debounced on change)
            if (nowMs - lastScreenMs >= 500) {
                lastScreenMs = nowMs;
                var scs = QueryScreens();
                string sj = SerializeScreens(scs);
                if (sj != lastScreensJson) {
                    lastScreensJson = sj;
                    var arr = Json.Deserialize<object>(sj);
                    var payload = new Dictionary<string, object>();
                    payload["screens"] = arr;
                    EmitEvent("screens", payload);
                }
            }

            // 5. DND Fullscreen check (2Hz)
            if (nowMs - lastDndMs >= 500) {
                lastDndMs = nowMs;
                bool dnd = CheckDndFullscreen();
                if (!lastDnd.HasValue || lastDnd.Value != dnd) {
                    lastDnd = dnd;
                    var payload = new Dictionary<string, object>();
                    payload["hidden"] = dnd;
                    payload["reason"] = dnd ? "fullscreen" : "";
                    EmitEvent("dnd", payload);
                }
            }

            // 6. Focused input / caret probe (async 4Hz so slow GUI threads never block cursor loop)
            if (nowMs - lastInputMs >= 250 && Interlocked.CompareExchange(ref inputBusy, 1, 0) == 0) {
                lastInputMs = nowMs;
                ThreadPool.QueueUserWorkItem(delegate {
                    try {
                        var zone = ProbeInputWithWatchdog(200);
                        string ij = zone == null ? "null" : Json.Serialize(zone);
                        if (ij != lastInputJson) {
                            lastInputJson = ij;
                            var payload = new Dictionary<string, object>();
                            payload["zone"] = zone;
                            EmitEvent("input", payload);
                        }
                    } catch { } finally {
                        Interlocked.Exchange(ref inputBusy, 0);
                    }
                });
            }

            // 7. System idle time heartbeat (1Hz)
            if (nowMs - lastIdleMs >= 1000) {
                lastIdleMs = nowMs;
                var payload = new Dictionary<string, object>();
                payload["idleMs"] = QueryIdleMs();
                EmitEvent("idle", payload);
            }

            // 8. Topmost guard (1Hz, skipped while dragging so active drag capture stays uninterrupted)
            long ov = overlayHwndVal;
            if (!isDragging && ov != 0 && nowMs - lastTopmostMs >= 1000) {
                lastTopmostMs = nowMs;
                IntPtr ohw = new IntPtr(ov);
                if (IsWindow(ohw)) {
                    SetWindowPos(ohw, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
                }
            }

            tick++;
            Thread.Sleep(ch != 0 ? 8 : 16);
        }
        return 0;
    }
}
