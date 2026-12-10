import { RuleConfigurator } from './ruleConfig';
import { DataValidator } from './validator';

const columns = [
  { name: 'SlopeEndCol', label: '顺坡终点', hidden: false },
  { name: 'ExtraCol1', label: '道岔前第一尺', hidden: false },
];

it('validates actual gauges using the configured nominal gauge without requiring a baseline to be measured', () => {
  const validator = new DataValidator();
  RuleConfigurator.configureRailRules(validator, columns, [
    'SlopeEndCol',
    'ExtraCol1',
  ]);
  const datasetId = 'P60-1/12';
  expect(
    validator.validateAll([
      { datasetId, SlopeEndCol: '1437', ExtraCol1: '1435' },
    ]),
  ).toEqual([]);
  expect(
    validator
      .validateAll([{ datasetId, SlopeEndCol: '1445', ExtraCol1: '1435' }])
      .map(({ ruleName }) => ruleName),
  ).toContain('SlopeEndCol_range');
  expect(
    validator
      .validateAll([{ datasetId, SlopeEndCol: '1437', ExtraCol1: '1456' }])
      .map(({ ruleName }) => ruleName),
  ).toContain('ExtraCol1_sum_with_reference_less_than_1456_fatal');
});

it('uses the legacy deviation rules for historical values', () => {
  const validator = new DataValidator();
  RuleConfigurator.configureRailRules(validator, columns);
  expect(
    validator.validateAll([
      { datasetId: 'P60-1/12', SlopeEndCol: '2', ExtraCol1: '3' },
    ]),
  ).toEqual([]);
});
