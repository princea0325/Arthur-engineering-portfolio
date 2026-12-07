# Jeep Diagnostic Box

A DIY diagnostic computer for a **2001 Jeep Cherokee (XJ, California emissions)**.
An ESP32-S3 plugs into the Jeep's OBD-II port, reads trouble codes, smog-readiness
monitors and live sensor data, and serves them to:

- a **phone dashboard** over Wi-Fi, and
- an **MCP server**, so an AI agent (like Claude) can diagnose the Jeep in plain English:
  *"Why is my Jeep failing smog?"*

Inspired by Muhammad Zulali's 1994 Cherokee projects, which reverse-engineered and
**controlled** an older Jeep. This project focuses on the **diagnostic** side, and the AI
is read-only by design.

## How it fits together

```
Jeep OBD-II port
     │  SAE J1850 VPW (Chrysler's OBD-II protocol)
SparkFun OBD-II UART board (STN1110)  ← translates to simple text commands
     │  serial: GPIO17 / GPIO18
ESP32-S3 DevKitC-1 (N16R8)            ← asks questions, serves a web API
     │  Wi-Fi
     ├──► Phone dashboard (codes, smog readiness, live gauges)
     └──► MCP server ──► Claude / any AI agent
```

## Hardware

| Part | Notes |
|---|---|
| ESP32-S3-DevKitC-1 **N16R8** | 16 MB flash, 8 MB octal PSRAM. Two USB-C ports: use the **right (COM / CH343P)** one. |
| SparkFun OBD-II UART (STN1110) | Supports J1850 VPW. Header pins need to be soldered. |
| OBD-II to DB9 cable | Connects the SparkFun board to the Jeep. |
| Breadboard + jumper wires | Male-to-female jumpers fit the board's pins. |

### Wiring

| SparkFun OBD board | ESP32-S3 pin | Why |
|---|---|---|
| TX | **GPIO18** | ESP32 *listens* here |
| RX | **GPIO17** | ESP32 *talks* here |
| GND | GND | shared ground reference |

Pins to avoid on this board:
- **GPIO35, 36, 37**: used internally by the 8 MB octal PSRAM
- **GPIO43/44** (the "TX"/"RX" labels at the top right): the board's own USB console
- **GPIO19/20**: native USB
- **GPIO0, 3, 45, 46**: boot "strapping" pins

> Check the SparkFun board's serial voltage with a multimeter before connecting.
> ESP32 pins are 3.3 V only.

## Build phases

- [x] **1. Hello, board**: blink the RGB status LED, print board info *(current step)*
- [ ] **2. Hello, Jeep**: send `ATZ` / `0100` to the OBD chip and get a reply
- [ ] **3. Decoders**: trouble codes (`03`, `07`), readiness (`0101`), live data, freeze frame
- [ ] **4. Dashboard**: ESP32 web API plus a phone app
- [ ] **5. MCP server**: let an AI agent run diagnostics
- [ ] **6. Stretch**: sniff the J1850 bus to decode transmission (TCU) and transfer-case messages

## Windows setup (one time)

1. Install **[VS Code](https://code.visualstudio.com/)**.
2. In VS Code, open the **Extensions** panel (`Ctrl+Shift+X`), search **PlatformIO IDE**, and install it.
   Wait for it to finish setting up, then restart VS Code if it asks.
3. Clone or download this repo, then in VS Code: **File → Open Folder →** `jeep-diagnostics/firmware`.
   PlatformIO reads `platformio.ini` and downloads the ESP32 tools. The first time takes a few minutes.
4. Plug the board's **right USB-C port (COM)** into your PC. Open **Device Manager → Ports (COM & LPT)**
   and look for a new COM port. If none appears, install the **WCH CH343 driver** from wch-ic.com.

## Step 1: flash "Hello, board"

1. Click the **✓ (Build)** button in the blue bar at the bottom of VS Code.
2. Click **→ (Upload)**. If the upload fails to connect, hold the **BOOT** button,
   tap **RST**, release **BOOT**, and try again.
3. Click the **🔌 (Serial Monitor)** button. You should see:

```
=====================================
  Hello from the Jeep Diagnostic Box!
=====================================
Chip model:   ESP32-S3 (rev 0)
CPU speed:    240 MHz
Flash size:   16 MB   (expect 16)
PSRAM size:   8 MB   (expect 8)

LED: BLUE   - connecting to Wi-Fi
LED: GREEN  - Jeep OK, no trouble codes
...
```

The RGB LED on the board cycles blue → green → yellow → red.
If the LED stays dark, change `RGB_LED_PIN` from `48` to `38` in `src/main.cpp`.
