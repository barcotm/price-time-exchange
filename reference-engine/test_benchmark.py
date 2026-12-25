"""Parser/metrics correctness checks, not performance measurements."""
import unittest
from benchmark import parse_response, metrics, percentile, workload


class BenchmarkTests(unittest.TestCase):
    def test_valid_responses(self):
        for line, status in [('OK,REST,7', 'REST'), ('OK,FILL,7,4', 'FILL'),
                             ('OK,CANCEL,7', 'CANCEL'), ('REJECT,7,NOT_FOUND', 'REJECT')]:
            self.assertEqual(parse_response(line, 7), status)

    def test_echo_mismatch_detects_desync(self):
        with self.assertRaisesRegex(ValueError, 'Stream desync'):
            parse_response('OK,REST,8', 7)

    def test_malformed_responses(self):
        for line in ['', 'OK', 'OK,FILL,7', 'OK,FILL,7,0', 'OK,FILL,7,x',
                     'OK,REST,7,extra', 'OK,OTHER,7', 'REJECT,7,']:
            with self.subTest(line=line), self.assertRaises(ValueError):
                parse_response(line, 7)

    def test_partial_run_counts_only_completed(self):
        result = metrics([10, 20], 2)
        self.assertEqual(result['completed'], 2)
        self.assertEqual(result['throughput'], 1)
        self.assertEqual(result['p50'], 15)

    def test_no_completed_samples(self):
        self.assertIsNone(percentile([], 99))
        self.assertEqual(metrics([], 0)['throughput'], 0)

    def test_workload_reproducible_and_no_self_trades(self):
        first = list(workload(100, 42))
        self.assertEqual(first, list(workload(100, 42)))
        self.assertNotEqual(first, list(workload(100, 43)))
        for request, _ in first:
            fields = request.strip().split(',')
            if fields[0] == 'LIMIT':
                self.assertEqual(fields[2], '1' if fields[3] == 'BUY' else '2')

    def test_interpolation(self):
        self.assertAlmostEqual(percentile([10, 20], 99.9), 19.99)


if __name__ == '__main__':
    unittest.main()
