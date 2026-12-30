import 'package:flutter/material.dart';

import '../../core/l10n/app_messages.dart';

class RiskDisclosurePage extends StatefulWidget {
  const RiskDisclosurePage({super.key});

  @override
  State<RiskDisclosurePage> createState() => _RiskDisclosurePageState();
}

class _RiskDisclosurePageState extends State<RiskDisclosurePage> {
  final _answers = <int, int>{};
  List<String> get _questions => [
        context.displayStrings.leverageRisk,
        context.displayStrings.liquidationRisk,
        context.displayStrings.checkRules
      ];

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(context.displayStrings.suitability)),
        body: ListView(padding: const EdgeInsets.all(24), children: [
          Card(
              child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Text(context.displayStrings.riskDetails))),
          const SizedBox(height: 16),
          ..._questions.asMap().entries.map((entry) => Card(
              child: RadioGroup<int>(
                  groupValue: _answers[entry.key],
                  onChanged: (value) {
                    if (value != null) {
                      setState(() => _answers[entry.key] = value);
                    }
                  },
                  child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Padding(
                            padding: const EdgeInsets.all(16),
                            child: Text(entry.value)),
                        RadioListTile<int>(
                            value: 1, title: Text(context.displayStrings.yes)),
                        RadioListTile<int>(
                            value: 0, title: Text(context.displayStrings.no)),
                      ])))),
          const SizedBox(height: 16),
          FilledButton(
              onPressed: _answers.length == _questions.length &&
                      _answers.values.every((value) => value == 1)
                  ? () => Navigator.pop(context, true)
                  : null,
              child: Text(context.displayStrings.confirmContinue)),
        ]),
      );
}
