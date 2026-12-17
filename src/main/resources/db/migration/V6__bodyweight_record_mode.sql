-- A bar/pull-up station is equipment, but an unweighted pull-up is recorded as bodyweight reps.
-- Change only the new metadata column; historical weights and snapshots stay untouched.
UPDATE action SET record_mode='REPS_ONLY'
WHERE name IN ('引体向上','俯卧撑','卷腹') AND equipment IN ('引体向上杆','无器械','自重');
