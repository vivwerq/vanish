// VANISH optional native companion host (com.vanish.companion).
// Implements Chrome/Brave/Edge/Firefox Native Messaging over stdio with zero
// external dependencies and no permanent background daemon.
package main

import (
	"encoding/binary"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"runtime"
	"strings"
)

const (
	hostName    = "com.vanish.companion"
	hostVersion = "0.2.0"
	maxMsgBytes = 1024 * 1024 // 1 MiB Chrome Native Messaging safety cap
)

type Request struct {
	Action string `json:"action"`
}

type Response struct {
	OK              bool   `json:"ok"`
	Name            string `json:"name,omitempty"`
	Version         string `json:"version,omitempty"`
	OS              string `json:"os,omitempty"`
	Arch            string `json:"arch,omitempty"`
	PID             int    `json:"pid,omitempty"`
	Mode            string `json:"mode,omitempty"`
	NativeMessaging bool   `json:"nativeMessaging,omitempty"`
	VirtualCamera   bool   `json:"virtualCamera,omitempty"`
	Note            string `json:"note,omitempty"`
	Error           string `json:"error,omitempty"`
}

type HostManifest struct {
	Name              string   `json:"name"`
	Description       string   `json:"description"`
	Path              string   `json:"path"`
	Type              string   `json:"type"`
	AllowedOrigins    []string `json:"allowed_origins,omitempty"`
	AllowedExtensions []string `json:"allowed_extensions,omitempty"`
}

func readMessage(r io.Reader) ([]byte, error) {
	var lenBuf [4]byte
	if _, err := io.ReadFull(r, lenBuf[:]); err != nil {
		return nil, err
	}
	msgLen := binary.LittleEndian.Uint32(lenBuf[:])
	if msgLen == 0 || msgLen > maxMsgBytes {
		return nil, fmt.Errorf("invalid message length: %d", msgLen)
	}
	buf := make([]byte, msgLen)
	if _, err := io.ReadFull(r, buf); err != nil {
		return nil, err
	}
	return buf, nil
}

func writeMessage(w io.Writer, payload any) error {
	data, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	if len(data) > maxMsgBytes {
		return errors.New("response exceeds native messaging limit")
	}
	var lenBuf [4]byte
	binary.LittleEndian.PutUint32(lenBuf[:], uint32(len(data)))
	if _, err := w.Write(lenBuf[:]); err != nil {
		return err
	}
	_, err = w.Write(data)
	return err
}

func handleRequest(raw []byte) Response {
	var req Request
	if err := json.Unmarshal(raw, &req); err != nil {
		return Response{OK: false, Error: "invalid JSON request"}
	}
	switch strings.ToLower(strings.TrimSpace(req.Action)) {
	case "ping":
		return Response{
			OK:      true,
			Name:    hostName,
			Version: hostVersion,
			OS:      runtime.GOOS,
			Arch:    runtime.GOARCH,
		}
	case "status":
		return Response{
			OK:      true,
			Name:    hostName,
			Version: hostVersion,
			OS:      runtime.GOOS,
			Arch:    runtime.GOARCH,
			PID:     os.Getpid(),
			Mode:    "on-demand",
		}
	case "capabilities":
		return Response{
			OK:              true,
			Version:         hostVersion,
			NativeMessaging: true,
			VirtualCamera:   false,
			Note:            "Optional companion host ready; system virtual camera drivers are deferred until extension limits justify them.",
		}
	default:
		return Response{OK: false, Error: "unknown action: " + req.Action}
	}
}

func buildManifest(browser, execPath, extID string) (HostManifest, error) {
	b := strings.ToLower(strings.TrimSpace(browser))
	if extID == "" {
		return HostManifest{}, errors.New("--extension-id is required")
	}
	m := HostManifest{
		Name:        hostName,
		Description: "VANISH optional local native companion (on-demand)",
		Path:        execPath,
		Type:        "stdio",
	}
	if b == "firefox" {
		m.AllowedExtensions = []string{extID}
	} else {
		m.AllowedOrigins = []string{fmt.Sprintf("chrome-extension://%s/", strings.TrimSuffix(extID, "/"))}
	}
	return m, nil
}

func manifestDir(browser string) (string, error) {
	home, err := os.UserHomeDir()
	if err != nil {
		return "", err
	}
	b := strings.ToLower(strings.TrimSpace(browser))
	switch runtime.GOOS {
	case "linux":
		switch b {
		case "chrome":
			return filepath.Join(home, ".config/google-chrome/NativeMessagingHosts"), nil
		case "brave":
			return filepath.Join(home, ".config/BraveSoftware/Brave-Browser/NativeMessagingHosts"), nil
		case "edge":
			return filepath.Join(home, ".config/microsoft-edge/NativeMessagingHosts"), nil
		case "firefox":
			return filepath.Join(home, ".mozilla/native-messaging-hosts"), nil
		}
	case "darwin":
		switch b {
		case "chrome":
			return filepath.Join(home, "Library/Application Support/Google/Chrome/NativeMessagingHosts"), nil
		case "brave":
			return filepath.Join(home, "Library/Application Support/BraveSoftware/Brave-Browser/NativeMessagingHosts"), nil
		case "edge":
			return filepath.Join(home, "Library/Application Support/Microsoft Edge/NativeMessagingHosts"), nil
		case "firefox":
			return filepath.Join(home, "Library/Application Support/Mozilla/NativeMessagingHosts"), nil
		}
	case "windows":
		return filepath.Join(os.Getenv("LOCALAPPDATA"), "VANISH", "NativeMessagingHosts"), nil
	}
	return "", fmt.Errorf("unsupported browser/OS combination: %s on %s", browser, runtime.GOOS)
}

func runStdioLoop(r io.Reader, w io.Writer) error {
	for {
		raw, err := readMessage(r)
		if errors.Is(err, io.EOF) {
			return nil
		}
		if err != nil {
			return err
		}
		resp := handleRequest(raw)
		if err := writeMessage(w, resp); err != nil {
			return err
		}
	}
}

func main() {
	showVersion := flag.Bool("version", false, "Print version and exit")
	printManifest := flag.Bool("print-manifest", false, "Print Native Messaging host manifest JSON")
	register := flag.Bool("register", false, "Write Native Messaging host manifest for the selected browser")
	unregister := flag.Bool("unregister", false, "Remove Native Messaging host manifest for the selected browser")
	browser := flag.String("browser", "chrome", "Target browser: chrome, brave, edge, firefox")
	extID := flag.String("extension-id", "", "Browser extension ID (Chrome/Brave/Edge ID or Firefox gecko ID)")
	flag.Parse()

	if *showVersion {
		fmt.Printf("%s %s (%s/%s)\n", hostName, hostVersion, runtime.GOOS, runtime.GOARCH)
		return
	}

	execPath, err := os.Executable()
	if err != nil {
		execPath = os.Args[0]
	}

	if *printManifest {
		m, err := buildManifest(*browser, execPath, *extID)
		if err != nil {
			fmt.Fprintln(os.Stderr, "error:", err)
			os.Exit(1)
		}
		out, _ := json.MarshalIndent(m, "", "  ")
		fmt.Println(string(out))
		return
	}

	if *register {
		m, err := buildManifest(*browser, execPath, *extID)
		if err != nil {
			fmt.Fprintln(os.Stderr, "error:", err)
			os.Exit(1)
		}
		dir, err := manifestDir(*browser)
		if err != nil {
			fmt.Fprintln(os.Stderr, "error:", err)
			os.Exit(1)
		}
		if err := os.MkdirAll(dir, 0o755); err != nil {
			fmt.Fprintln(os.Stderr, "error:", err)
			os.Exit(1)
		}
		dest := filepath.Join(dir, hostName+".json")
		out, _ := json.MarshalIndent(m, "", "  ")
		if err := os.WriteFile(dest, append(out, '\n'), 0o644); err != nil {
			fmt.Fprintln(os.Stderr, "error:", err)
			os.Exit(1)
		}
		fmt.Printf("Registered %s manifest at %s\n", *browser, dest)
		if runtime.GOOS == "windows" {
			fmt.Printf("Note: On Windows, also add a HKCU registry key pointing to %s (does NOT bypass extension install policies).\n", dest)
		}
		return
	}

	if *unregister {
		dir, err := manifestDir(*browser)
		if err != nil {
			fmt.Fprintln(os.Stderr, "error:", err)
			os.Exit(1)
		}
		dest := filepath.Join(dir, hostName+".json")
		if err := os.Remove(dest); err != nil && !errors.Is(err, os.ErrNotExist) {
			fmt.Fprintln(os.Stderr, "error:", err)
			os.Exit(1)
		}
		fmt.Printf("Removed %s manifest (if present): %s\n", *browser, dest)
		return
	}

	// Default: Native Messaging stdio session (spawned on demand by the browser).
	if err := runStdioLoop(os.Stdin, os.Stdout); err != nil {
		fmt.Fprintln(os.Stderr, "vanish-companion:", err)
		os.Exit(1)
	}
}
