import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { __resetDirsFromEnvForTests, getCustomThemesDir, removeWithRetries, setAgentDir } from "@oh-my-pi/pi-utils";
import { builtinThemes } from "@oh-my-pi/pi-tui/theme/loader";
import { currentTheme, setCurrentTheme } from "@oh-my-pi/pi-tui/theme/runtime";
import type { ResolvedTheme } from "@oh-my-pi/pi-tui/theme/theme";
import { getThemePreferences, initTheme, setThemeSlot } from "../src/ui/theme/service";
import { restoreEnvValue } from "./helpers/settings-test-state";

const DARK_TERMINAL = { truecolor: true, colors: 16_777_216, dark: true } as const;
const ENV_KEYS = ["PI_CODING_AGENT_DIR", "OMP_PROFILE", "PI_PROFILE"] as const;

let savedEnv: Record<string, string | undefined>;
let savedTheme: ResolvedTheme;
let agentDir: string;

beforeEach(async () => {
	savedEnv = Object.fromEntries(ENV_KEYS.map(key => [key, process.env[key]]));
	savedTheme = currentTheme();
	agentDir = await fs.mkdtemp(path.join(os.tmpdir(), "omp-theme-slot-"));
	setAgentDir(agentDir);
});

afterEach(async () => {
	initTheme({ dark: undefined, light: undefined, capabilities: DARK_TERMINAL });
	setCurrentTheme(savedTheme);
	for (const key of ENV_KEYS) restoreEnvValue(key, savedEnv[key]);
	__resetDirsFromEnvForTests();
	await removeWithRetries(agentDir);
});

// A typo in `theme.dark` / `theme.light` used to replace the slot, fail to load and
// silently apply the built-in `dark` theme in auto mode. It now keeps the previous slot.
describe("theme slots refuse unknown theme names", () => {
	test("startup with a misspelled slot keeps the previous theme", () => {
		initTheme({ dark: "titanium", capabilities: DARK_TERMINAL });
		initTheme({ dark: "titanum", capabilities: DARK_TERMINAL });
		expect(currentTheme().name).toBe("titanium");
		expect(getThemePreferences().dark).toBe("titanium");
	});

	test("changing a slot to a misspelled name keeps the active theme", async () => {
		initTheme({ dark: "titanium", capabilities: DARK_TERMINAL });
		await setThemeSlot("dark", "titanum");
		expect(currentTheme().name).toBe("titanium");
		expect(getThemePreferences().dark).toBe("titanium");
	});

	test("a custom theme file is a known name", async () => {
		await fs.mkdir(getCustomThemesDir(), { recursive: true });
		await Bun.write(
			path.join(getCustomThemesDir(), "mine.json"),
			JSON.stringify({ ...builtinThemes().titanium, name: "mine" }),
		);
		initTheme({ dark: "titanium", capabilities: DARK_TERMINAL });
		await setThemeSlot("dark", "mine");
		expect(currentTheme().name).toBe("mine");
	});
});
