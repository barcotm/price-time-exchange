"""Sequential TCP latency tester. No benchmark results have been collected.
Every timing sample represents one completed request/response round trip.
"""
import argparse
import csv
import json
import platform
from pathlib import Path
import math
import random
import socket
import time


def parse_response(line, expected_id):
    """Validate shape AND echoed ID, so a stream desync cannot look successful."""
    fields = line.strip().split(',')
    if fields[0] == 'REJECT' and len(fields) == 3 and fields[2]:
        echoed, status = fields[1], 'REJECT'
    elif fields[0] == 'OK' and len(fields) >= 3:
        status, echoed = fields[1], fields[2]
        if status in ('REST', 'CANCEL') and len(fields) != 3:
            raise ValueError('Malformed response')
        if status == 'FILL':
            if len(fields) != 4 or not fields[3].isdigit() or int(fields[3]) <= 0:
                raise ValueError('Malformed fill')
        elif status not in ('REST', 'CANCEL'):
            raise ValueError('Unknown response')
    else:
        raise ValueError('Malformed response')
    if echoed != str(expected_id):
        raise ValueError(f'Stream desync: expected ID {expected_id}, received {echoed}')
    return status


def percentile(samples, percent):
    """Linearly interpolate sorted samples; return None when nothing completed."""
    if not samples:
        return None
    values = sorted(samples)
    position = (len(values) - 1) * percent / 100
    lower, upper = math.floor(position), math.ceil(position)
    return values[lower] + (values[upper] - values[lower]) * (position - lower)


def metrics(samples, elapsed_seconds):
    """Use completed samples, not requested orders, for partial-run throughput."""
    return {'completed': len(samples),
            'throughput': len(samples) / elapsed_seconds if elapsed_seconds > 0 else 0,
            **{f'p{p}': percentile(samples, p) for p in (50, 95, 99, 99.9)}}


def workload(count, seed):
    """Pre-generate a reproducible synthetic workload independent of responses.
    BUY account 1 and SELL account 2 never self-trade. Cancellations target
    previously submitted IDs, including ones that may already be filled.
    """
    rng = random.Random(seed)
    known_ids = []
    for index in range(count):
        request_id = index + 1
        if known_ids and rng.random() < 0.15:
            request_id = rng.choice(known_ids)
            request = f'CANCEL,{request_id}\n'
        else:
            side = rng.choice(('BUY', 'SELL'))
            user = 1 if side == 'BUY' else 2
            price = max(1, round(rng.gauss(10000, 20)))
            quantity = max(1, round(rng.gauss(30, 10)))
            request = f'LIMIT,{request_id},{user},{side},{price},{quantity}\n'
            known_ids.append(request_id)
        yield request, request_id


def run(host, port, warm_up, orders, seed=42):
    """Time one completed TCP round trip at a time, not internal match time.
    Report responses separately from successful operations; rejects are timed too.
    Warm-up is excluded, and an interrupted request never becomes a sample.
    """
    requests = list(workload(warm_up + orders, seed))
    samples, statuses, rejection_reasons, rows = [], {}, {}, []
    failure = None
    measured_start = None
    with socket.create_connection((host, port), timeout=5) as connection:
        connection.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        with connection.makefile('rb') as reader:
            for index, (request, request_id) in enumerate(requests):
                if index == warm_up:
                    measured_start = time.perf_counter()
                start = time.perf_counter_ns()
                try:
                    connection.sendall(request.encode('ascii'))
                    line = reader.readline(4097)
                    if not line or len(line) > 4096 or not line.endswith(b'\n'):
                        raise ValueError('Incomplete or oversized response')
                    response = line.decode('ascii').strip()
                    status = parse_response(response, request_id)
                    if status != 'REJECT' and ((request.startswith('CANCEL') and status != 'CANCEL')
                            or (request.startswith('LIMIT') and status not in ('REST', 'FILL'))):
                        raise ValueError('Response does not match request type')
                except (OSError, ValueError, UnicodeError) as error:
                    failure = str(error)
                    break
                latency = (time.perf_counter_ns() - start) / 1000
                if index >= warm_up:
                    samples.append(latency)
                    statuses[status] = statuses.get(status, 0) + 1
                    reason = response.split(',')[2] if status == 'REJECT' else ''
                    if reason:
                        rejection_reasons[reason] = rejection_reasons.get(reason, 0) + 1
                    rows.append((index - warm_up + 1, request.split(',')[0], status, reason, latency))
    elapsed = time.perf_counter() - measured_start if measured_start is not None else 0
    result = metrics(samples, elapsed)
    result['elapsed_seconds'] = elapsed
    result['accepted'] = len(samples) - statuses.get('REJECT', 0)
    return result, statuses, rejection_reasons, rows, failure


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--host', default='localhost')
    parser.add_argument('--port', type=int, default=9999)
    parser.add_argument('--warm-up', type=int, default=1000)
    parser.add_argument('--orders', type=int, default=10000)
    parser.add_argument('--seed', type=int, default=42)
    parser.add_argument('--mode', choices=('memory', 'postgres', 'unspecified'), default='unspecified',
                        help='Label the mode of your running server (not auto-detected).')
    parser.add_argument('--output', type=Path, help='Write machine-readable JSON summary.')
    parser.add_argument('--samples', type=Path, help='Write one CSV row per measured request.')
    args = parser.parse_args()
    if args.warm_up < 0 or args.orders <= 0:
        parser.error('Warm-up must be nonnegative; orders must be positive')
    try:
        result, statuses, reasons, rows, failure = run(args.host, args.port, args.warm_up, args.orders, args.seed)
    except OSError as error:
        parser.exit(1, f'Connection failed: {error}\n')
    print('Latency unit: microseconds. Sequential request/response load.')
    print(result)
    print('Completed response counts:', statuses)
    print('Rejection reasons:', reasons)
    summary = {'mode': args.mode, 'seed': args.seed, 'warm_up': args.warm_up,
               'requested': args.orders, 'metrics': result, 'statuses': statuses,
               'rejections': reasons, 'failure': failure,
               'client': {'platform': platform.platform(), 'python': platform.python_version()}}
    if args.output:
        args.output.write_text(json.dumps(summary, indent=2) + '\n', encoding='utf-8')
    if args.samples:
        with args.samples.open('w', newline='', encoding='utf-8') as file:
            writer = csv.writer(file)
            writer.writerow(['request_number', 'request_type', 'status', 'reject_reason', 'latency_us'])
            writer.writerows(rows)
    if failure:
        print('Partial run:', failure)
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
