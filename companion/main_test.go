package main

import (
	"bytes"
	"encoding/json"
	"testing"
)

func TestNativeMessagingPingRoundTrip(t *testing.T) {
	var in bytes.Buffer
	if err := writeMessage(&in, Request{Action: "ping"}); err != nil {
		t.Fatalf("writeMessage failed: %v", err)
	}
	var out bytes.Buffer
	if err := runStdioLoop(&in, &out); err != nil {
		t.Fatalf("runStdioLoop failed: %v", err)
	}
	raw, err := readMessage(&out)
	if err != nil {
		t.Fatalf("readMessage failed: %v", err)
	}
	var resp Response
	if err := json.Unmarshal(raw, &resp); err != nil {
		t.Fatalf("unmarshal failed: %v", err)
	}
	if !resp.OK || resp.Name != hostName || resp.Version != hostVersion {
		t.Fatalf("unexpected response: %+v", resp)
	}
}

func TestCapabilitiesAndUnknownAction(t *testing.T) {
	capResp := handleRequest([]byte(`{"action":"capabilities"}`))
	if !capResp.OK || !capResp.NativeMessaging || capResp.VirtualCamera {
		t.Fatalf("unexpected capabilities response: %+v", capResp)
	}
	errResp := handleRequest([]byte(`{"action":"does_not_exist"}`))
	if errResp.OK || errResp.Error == "" {
		t.Fatalf("expected error response, got: %+v", errResp)
	}
}

func TestBuildManifestOrigins(t *testing.T) {
	chrome, err := buildManifest("chrome", "/usr/bin/vanish-companion", "abcdefghijklmnop")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(chrome.AllowedOrigins) != 1 || chrome.AllowedOrigins[0] != "chrome-extension://abcdefghijklmnop/" {
		t.Fatalf("bad chrome allowed_origins: %+v", chrome.AllowedOrigins)
	}
	ff, err := buildManifest("firefox", "/usr/bin/vanish-companion", "vanish-meet-exit@vanish-extension.dev")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(ff.AllowedExtensions) != 1 || ff.AllowedExtensions[0] != "vanish-meet-exit@vanish-extension.dev" {
		t.Fatalf("bad firefox allowed_extensions: %+v", ff.AllowedExtensions)
	}
}
