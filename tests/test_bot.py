"""Unit tests for bot.py image classification, rule engine, and Telegram / commands."""
from pathlib import Path
import tempfile
import unittest

import bot

TESTS_DIR = Path(__file__).resolve().parent


class TestBotClassification(unittest.TestCase):
    def setUp(self):
        self.catalog = bot.get_catalog()

    def test_artifact_sample_1(self):
        raw = (TESTS_DIR / "hell_sample_1.png").read_bytes()
        info = bot.classify_hell_image(raw, ["#Hell"], self.catalog)
        self.assertTrue(info["valid"])
        self.assertEqual(info["tasks"], ["artifact"])
        self.assertIn("artifact_coin", info["rewards"])
        self.assertIn("artifact_book", info["rewards"])
        self.assertIn("artifact_brush", info["rewards"])
        self.assertIn("brilliant_orb", info["rewards"])
        self.assertEqual(info["unknown_tasks"], 0)
        self.assertEqual(info["unknown_rewards"], 0)

    def test_artifact_sample_2(self):
        raw = (TESTS_DIR / "hell_sample_2.png").read_bytes()
        info = bot.classify_hell_image(raw, ["#Hell", "#Watcher"], self.catalog)
        self.assertTrue(info["valid"])
        self.assertEqual(info["tasks"], ["artifact"])
        self.assertIn("watcher", info["rewards"])
        self.assertEqual(info["unknown_tasks"], 0)
        self.assertEqual(info["unknown_rewards"], 0)

    def test_hunt_watcher_sample(self):
        raw = (TESTS_DIR / "hell_sample_hunt_watcher.jpg").read_bytes()
        info = bot.classify_hell_image(raw, ["#Hell", "#Watcher"], self.catalog)
        self.assertEqual(info["tasks"], ["hunt"])
        self.assertIn("watcher", info["rewards"])

    def test_merging_training_chaoscore_sample(self):
        raw = (TESTS_DIR / "hell_sample_merging_training_chaoscore.jpg").read_bytes()
        info = bot.classify_hell_image(raw, ["#Hell", "#ChaosCore"], self.catalog)
        self.assertEqual(set(info["tasks"]), {"merging", "training"})
        self.assertIn("chaos_core", info["rewards"])
        self.assertIn("artifact_coin", info["rewards"])

    def test_three_tasks_brilliantorb_sample(self):
        raw = (TESTS_DIR / "hell_sample_3tasks_brilliantorb.jpg").read_bytes()
        info = bot.classify_hell_image(raw, ["#Hell", "#BrilliantOrb"], self.catalog)
        self.assertEqual(set(info["tasks"]), {"merging", "training", "research"})
        self.assertIn("brilliant_orb", info["rewards"])
        self.assertIn("bright_orb", info["rewards"])
        self.assertIn("talent_orb", info["rewards"])


class TestRuleEngineAndCommands(unittest.TestCase):
    def setUp(self):
        self.catalog = bot.get_catalog()

    def test_parse_and_match_rules(self):
        info = {"valid": True, "tasks": ["research", "training"], "rewards": ["watcher", "talent_orb"]}

        r1 = {"id": 1, **bot.parse_rule_expr("research + watcher", self.catalog), "enabled": True}
        self.assertTrue(bot.rule_matches(r1, info))

        r2 = {"id": 2, **bot.parse_rule_expr("merging|research + #Watcher -labyrinth", self.catalog), "enabled": True}
        self.assertTrue(bot.rule_matches(r2, info))

        r3 = {"id": 3, **bot.parse_rule_expr("watcher -training", self.catalog), "enabled": True}
        self.assertFalse(bot.rule_matches(r3, info))

        # Vietnamese aliases
        r4 = {"id": 4, **bot.parse_rule_expr("nghiencuu + nguoigiamho", self.catalog), "enabled": True}
        self.assertEqual(r4["expr"], "research + watcher")
        self.assertTrue(bot.rule_matches(r4, info))

        # Invalid token raises ValueError
        with self.assertRaises(ValueError):
            bot.parse_rule_expr("research + invalid_xyz", self.catalog)

    def test_commands_lifecycle(self):
        state = bot.default_state()
        self.assertEqual(len(state["rules"]), 1)

        reply, mutated, _ = bot.handle_command("/add research|merging + watcher -hunt", state, self.catalog)
        self.assertTrue(mutated)
        self.assertIn("#2", reply)
        self.assertEqual(len(state["rules"]), 2)

        # Duplicate should not mutate
        reply, mutated, _ = bot.handle_command("/add research|merging + watcher -hunt", state, self.catalog)
        self.assertFalse(mutated)

        # Off / On
        reply, mutated, _ = bot.handle_command("/off 1", state, self.catalog)
        self.assertTrue(mutated)
        self.assertFalse(state["rules"][0]["enabled"])

        reply, mutated, _ = bot.handle_command("/on 1", state, self.catalog)
        self.assertTrue(mutated)
        self.assertTrue(state["rules"][0]["enabled"])

        # Pause / Resume
        reply, mutated, _ = bot.handle_command("/pause", state, self.catalog)
        self.assertTrue(mutated)
        self.assertTrue(state["paused"])

        reply, mutated, _ = bot.handle_command("/resume", state, self.catalog)
        self.assertTrue(mutated)
        self.assertFalse(state["paused"])

        # Delete
        reply, mutated, _ = bot.handle_command("/del 2", state, self.catalog)
        self.assertTrue(mutated)
        self.assertEqual(len(state["rules"]), 1)

        # Catalog & Test
        reply, mutated, _ = bot.handle_command("/catalog chests", state, self.catalog)
        self.assertFalse(mutated)
        self.assertIn("gryphon_chest", reply)

        reply, mutated, action = bot.handle_command("/test", state, self.catalog)
        self.assertFalse(mutated)
        self.assertEqual(action, {"type": "test_latest"})

    def test_local_state_store_roundtrip(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = str(Path(tmp) / "state.json")
            store = bot.StateStore(local_path=path)
            st = store.load()
            bot.handle_command("/add chaos_core", st, self.catalog)
            store.save(st)
            st2 = store.load()
            self.assertEqual([r["expr"] for r in st2["rules"]], ["artifact", "chaos_core"])


if __name__ == "__main__":
    unittest.main()
