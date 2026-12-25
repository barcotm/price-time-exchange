"""Sequential TCP latency tester. No benchmark results have been collected.
Every timing sample represents one completed request/response round trip.
"""
import argparse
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


def run(host, port, warm_up, orders):
    """Generate Gaussian price/quantity traffic, with occasional cancellations.
    REJECT is also a completed operation. Warm-up is excluded from metrics.
    """
    samples, statuses, known_ids = [], {}, []
    failure = None
    measured_start = None
    with socket.create_connection((host, port), timeout=5) as connection:
        connection.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        with connection.makefile('rb') as reader:
            for index in range(warm_up + orders):
                if index == warm_up:
                    measured_start = time.perf_counter()
                request_id = index + 1
                if known_ids and random.random() < 0.15:
                    request_id = random.choice(known_ids)
                    request = f'CANCEL,{request_id}\n'
                else:
                    side = random.choice(('BUY', 'SELL'))
                    price = max(1, round(random.gauss(10000, 20)))
                    quantity = max(1, round(random.gauss(30, 10)))
                    request = f'LIMIT,{request_id},{1 + index % 2},{side},{price},{quantity}\n'
                    known_ids.append(request_id)
                start = time.perf_counter_ns()
                try:
                    connection.sendall(request.encode('ascii'))
                    line = reader.readline(4097)
                    if not line or len(line) > 4096 or not line.endswith(b'\n'):
                        raise ValueError('Incomplete or oversized response')
                    status = parse_response(line.decode('ascii'), request_id)
                except (OSError, ValueError, UnicodeError) as error:
                    failure = str(error)
                    break  # uncompleted request is not a timing sample
                if index >= warm_up:
                    samples.append((time.perf_counter_ns() - start) / 1000)
                    statuses[status] = statuses.get(status, 0) + 1
    elapsed = time.perf_counter() - measured_start if measured_start is not None else 0
    return metrics(samples, elapsed), statuses, failure


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--host', default='localhost')
    parser.add_argument('--port', type=int, default=9999)
    parser.add_argument('--warm-up', type=int, default=1000)
    parser.add_argument('--orders', type=int, default=10000)
    args = parser.parse_args()
    if args.warm_up < 0 or args.orders <= 0:
        parser.error('Warm-up must be nonnegative; orders must be positive')
    try:
        result, statuses, failure = run(args.host, args.port, args.warm_up, args.orders)
    except OSError as error:
        parser.exit(1, f'Connection failed: {error}\n')
    print('Latency unit: microseconds. Sequential request/response load.')
    print(result)
    print('Completed response counts:', statuses)
    if failure:
        print('Partial run:', failure)
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
