"""Kontrola tego, czy konwersja zachowała ważne części istniejącej sceny."""
import json, unittest
from pathlib import Path

class ConversionTests(unittest.TestCase):
    def test_scene_has_original_content(self):
        path = Path('public/assets/campus.json')
        self.assertTrue(path.exists(), 'Scena nie została jeszcze przekonwertowana')
        scene = json.loads(path.read_text(encoding='utf-8'))
        self.assertGreater(len(scene['nodes']), 350)
        self.assertEqual(len(scene['items']), 22)
        self.assertEqual(len(scene['actors']), 12)
        self.assertTrue(scene['director']['SeatAnchor'])
        self.assertGreater(len(scene['geometries']), 30)
        self.assertFalse(scene['report']['missingAssets'])
        self.assertTrue(all(isinstance(node['text']['text'], str) for node in scene['nodes'] if node.get('text')))
        self.assertTrue(all('r' in node['text']['color'] for node in scene['nodes'] if node.get('text')))
        students = [node for node in scene['nodes'] if node.get('character') and node['active']]
        self.assertTrue(all(node['scale'][0] > .8 for node in students))
        teacher = next(node for node in students if node['name'] == 'Nauczyciel')
        self.assertAlmostEqual(teacher['position'][1], 4.4, places=3)

if __name__ == '__main__':
    unittest.main()
