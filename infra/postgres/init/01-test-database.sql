-- Integration tests run against their own database so they never touch local dev data.
CREATE DATABASE readers_planet_test OWNER rp;
