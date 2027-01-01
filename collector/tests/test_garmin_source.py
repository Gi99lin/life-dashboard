from unittest.mock import MagicMock

from collector.run_collect import attach_sport_summary
from collector.sources.garmin_source import classify_activity, fetch_garmin_day


def test_classify_activity_categories():
    assert classify_activity({'activityName': 'Картинг школа', 'activityType': {'typeKey': 'other'}}) == 'karting'
    assert classify_activity({'activityName': 'Indoor Karting', 'activityType': {'typeKey': 'motorsport'}}) == 'karting'
    assert classify_activity({'activityName': 'Дома турник', 'activityType': {'typeKey': 'other'}}) == 'home_strength'
    assert classify_activity({'activityName': 'Workout', 'activityType': {'typeKey': 'strength_training'}}) == 'home_strength'
    assert classify_activity({'activityName': 'Morning Walk', 'activityType': {'typeKey': 'walking'}}) == 'other'


def test_fetch_garmin_day_extracts_activities_and_weight_from_grams():
    client = MagicMock()
    client.get_stats.return_value = {'totalSteps': 8100}
    client.get_sleep_data.return_value = None
    client.get_spo2_data.return_value = None
    client.get_heart_rates.return_value = None
    client.get_activities_by_date.return_value = [
        {
            'activityId': 1,
            'activityName': 'Силовая дома',
            'activityType': {'typeKey': 'strength_training'},
            'duration': 2400,
            'averageHR': 124,
            'maxHR': 152,
            'calories': 280,
        },
        {
            'activityId': 2,
            'activityName': 'Картинг тренировка',
            'activityType': {'typeKey': 'other'},
            'duration': 1800,
            'averageHR': 158,
        },
    ]
    client.get_daily_weigh_ins.return_value = {
        'dateWeightList': [{'weight': 84200, 'bodyFat': 21.4}],
    }

    day = fetch_garmin_day(client, '2027-01-04')
    assert day['steps'] == 8100
    assert day['weight_kg'] == 84.2
    assert day['body_fat_pct'] == 21.4
    assert len(day['activities']) == 2
    assert day['activities'][0]['category'] == 'home_strength'
    assert day['activities'][0]['duration_min'] == 40.0
    assert day['activities'][1]['category'] == 'karting'


def test_fetch_garmin_day_degrades_gracefully_on_activity_and_weight_errors():
    client = MagicMock()
    client.get_stats.return_value = {'totalSteps': 5000}
    client.get_sleep_data.return_value = None
    client.get_spo2_data.return_value = None
    client.get_heart_rates.return_value = None
    client.get_activities_by_date.side_effect = RuntimeError('boom')
    client.get_daily_weigh_ins.side_effect = RuntimeError('no weigh-ins')
    client.get_body_composition.side_effect = RuntimeError('no body comp')

    day = fetch_garmin_day(client, '2027-01-04')
    assert day == {'steps': 5000}


def test_attach_sport_summary_counts_weeks_streak_and_weight_delta():
    metrics = {'days': {}, 'meta': {}}
    # Previous week (2027-W01: Jan 4–10): 2 home workouts + 1 karting
    metrics['days']['2027-01-04'] = {
        'date': '2027-01-04', 'weekday': 'Пн', 'week_iso': '2027-W01',
        'garmin': {'activities': [{'category': 'home_strength'}], 'weight_kg': 84.0},
    }
    metrics['days']['2027-01-07'] = {
        'date': '2027-01-07', 'weekday': 'Чт', 'week_iso': '2027-W01',
        'garmin': {'activities': [{'category': 'home_strength'}], 'weight_kg': 83.8},
    }
    metrics['days']['2027-01-09'] = {
        'date': '2027-01-09', 'weekday': 'Сб', 'week_iso': '2027-W01',
        'garmin': {'activities': [{'category': 'karting'}], 'weight_kg': 83.6},
    }
    # Current week (2027-W02: Jan 11–17): 1 home workout so far
    metrics['days']['2027-01-11'] = {
        'date': '2027-01-11', 'weekday': 'Пн', 'week_iso': '2027-W02',
        'garmin': {'activities': [{'category': 'home_strength'}], 'weight_kg': 83.4},
    }
    # Add 7 earlier days for weight delta comparison
    for idx in range(7):
        d = f'2026-12-{25 + idx:02d}'
        metrics['days'][d] = {
            'date': d, 'weekday': 'Вт', 'week_iso': '2026-W52',
            'garmin': {'weight_kg': 85.0},
        }

    attach_sport_summary(metrics, today='2027-01-12')
    sport = metrics['meta']['sport_auto']
    assert sport['current_week_iso'] == '2027-W02'
    assert sport['home_done'] == 1
    assert sport['home_days'] == ['Пн']
    assert sport['karting_done'] == 0
    assert sport['green_streak'] == 1
    assert sport['weight_7d_avg'] is not None
    assert sport['weight_delta_7d'] < 0
