// Knobs for PLATTENBAU. Sends one line like "0|512|1023" about 100 times per second,
// which is the format of deej (https://github.com/omriharel/deej), so it works with both.
//
// Wiring of each potentiometer: outer pins to VCC and GND, middle pin to an analog input.
// The Pro Micro has A0 to A3 and A6 to A10. A4 and A5 do not exist on its header,
// so the original deej sketch with five sliders reads two open pins there.

const uint8_t KNOBS[] = {A0, A1, A2};
const uint8_t COUNT = sizeof(KNOBS) / sizeof(KNOBS[0]);

void setup() {
  for (uint8_t i = 0; i < COUNT; i++) {
    pinMode(KNOBS[i], INPUT);
  }
  Serial.begin(9600);
}

void loop() {
  for (uint8_t i = 0; i < COUNT; i++) {
    // The first reading after switching the input still contains some of the previous knob.
    analogRead(KNOBS[i]);
    uint16_t sum = 0;
    for (uint8_t n = 0; n < 8; n++) {
      sum += analogRead(KNOBS[i]);
    }
    if (i > 0) {
      Serial.print('|');
    }
    Serial.print(sum / 8);
  }
  Serial.println();
  delay(10);
}
