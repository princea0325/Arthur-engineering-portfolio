// =============================================================
//  Jeep Diagnostic Box - Step 1: "Hello, board"
// =============================================================
//  Goal: prove the board, USB cable, and tools all work
//  BEFORE we involve the Jeep.
//
//  What it does:
//    1. Prints a hello message and board info to your computer.
//    2. Cycles the built-in RGB LED through our status colors.
//
//  Every Arduino program has two main functions:
//    setup() - runs ONCE when the board powers on or resets.
//    loop()  - runs FOREVER after setup() finishes.
// =============================================================

#include <Arduino.h>

// The little color LED on the board. On most ESP32-S3-DevKitC-1
// boards it is on GPIO48. (Some newer "v1.1" boards use GPIO38;
// if your LED stays dark, change this to 38.)
const int RGB_LED_PIN = 48;

// Our planned status colors for the finished Jeep box.
// Each color is a mix of Red, Green, Blue, each 0-255.
// We keep brightness low (max ~40) because this LED is VERY bright.
struct Color {
  const char* name;
  uint8_t r, g, b;
};

const Color STATUS_COLORS[] = {
  {"BLUE   - connecting to Wi-Fi",        0,  0, 40},
  {"GREEN  - Jeep OK, no trouble codes",   0, 40,  0},
  {"YELLOW - codes found / not smog-ready", 40, 25,  0},
  {"RED    - can't reach the Jeep",       40,  0,  0},
};
const int NUM_COLORS = sizeof(STATUS_COLORS) / sizeof(STATUS_COLORS[0]);

void setup() {
  // Open the serial connection to your computer at 115200 bits/sec.
  // (This number must match monitor_speed in platformio.ini.)
  Serial.begin(115200);
  delay(1000);  // give your computer a moment to open the monitor

  Serial.println();
  Serial.println("=====================================");
  Serial.println("  Hello from the Jeep Diagnostic Box!");
  Serial.println("=====================================");

  // Print some facts about the chip. This double-checks that
  // our platformio.ini memory settings match the real board.
  Serial.printf("Chip model:   %s (rev %d)\n", ESP.getChipModel(), (int)ESP.getChipRevision());
  Serial.printf("CPU speed:    %d MHz\n", (int)ESP.getCpuFreqMHz());
  Serial.printf("Flash size:   %d MB   (expect 16)\n", (int)(ESP.getFlashChipSize() / (1024 * 1024)));
  Serial.printf("PSRAM size:   %d MB   (expect 8)\n", (int)(ESP.getPsramSize() / (1024 * 1024)));
  Serial.println();
}

void loop() {
  // Go through each status color, one per second.
  for (int i = 0; i < NUM_COLORS; i++) {
    const Color& c = STATUS_COLORS[i];
    neopixelWrite(RGB_LED_PIN, c.r, c.g, c.b);  // set the LED color
    Serial.printf("LED: %s\n", c.name);
    delay(1000);                                 // wait 1 second (1000 ms)
  }
}
