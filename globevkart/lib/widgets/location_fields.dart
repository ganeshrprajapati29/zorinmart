import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/theme/tokens.dart';
import '../core/utils/constants.dart';
import '../data/models/json.dart';
import '../data/providers.dart';
import 'form_fields.dart';

/// State / city / PIN chosen in [LocationFields].
class PlaceValue {
  const PlaceValue({this.state, this.city, this.pincode});
  final String? state;
  final String? city;
  final String? pincode;
}

/// All-India city list for a state (major cities first, then every district) from GET /geo/cities.
final citiesProvider = FutureProvider.family<List<String>, String>((ref, state) async {
  try {
    final d = await ref.watch(apiClientProvider).get<Json>('/geo/cities', query: {'state': state}, parse: asJson);
    final list = strList(d['cities']).where((c) => c.isNotEmpty).toList();
    if (list.isNotEmpty) return list;
  } catch (_) {/* offline or older API — fall back to the built-in list */}
  return kIndiaStates[state] ?? const [];
});

const _other = '+ Other city / town (type it)';

/// PIN code (optional, fills state + city) → state → city with every district and a "type your town" option.
class LocationFields extends ConsumerStatefulWidget {
  const LocationFields({super.key, required this.onChanged, this.initial = const PlaceValue(), this.labels = const ['State', 'City', 'PIN code']});
  final ValueChanged<PlaceValue> onChanged;
  final PlaceValue initial;
  final List<String> labels;
  @override
  ConsumerState<LocationFields> createState() => _LocationFieldsState();
}

class _LocationFieldsState extends ConsumerState<LocationFields> {
  final _pin = TextEditingController();
  String? _state, _city, _pinNote;
  bool _pinOk = false;
  int _rev = 0; // bumps when the PIN fills state/city so the pickers pick up the new values

  @override
  void initState() {
    super.initState();
    _state = widget.initial.state;
    _city = widget.initial.city;
    if (widget.initial.pincode != null) {
      _pin.text = widget.initial.pincode!;
      _pinOk = true;
    }
  }

  @override
  void dispose() {
    _pin.dispose();
    super.dispose();
  }

  void _emit() => widget.onChanged(PlaceValue(state: _state, city: _city, pincode: _pinOk ? _pin.text : null));

  Future<void> _lookup(String pin) async {
    if (pin.length != 6) {
      setState(() {
        _pinOk = false;
        _pinNote = null;
      });
      _emit();
      return;
    }
    try {
      final d = await ref.read(apiClientProvider).get<Json>('/geo/pincode/$pin', parse: asJson);
      if (!mounted || _pin.text != pin) return;
      final areas = strList(d['areas']);
      setState(() {
        _state = str(d['state']);
        _city = str(d['city']);
        _pinOk = true;
        _pinNote = '${areas.take(3).join(', ')}${areas.length > 3 ? ' +${areas.length - 3} more' : ''} — $_city, $_state';
        _rev++;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _pinOk = false;
        _pinNote = 'PIN code not found — choose the state and city instead.';
      });
    }
    _emit();
  }

  Future<void> _typeCity() async {
    final c = TextEditingController(text: _city ?? '');
    final typed = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(widget.labels[1]),
        content: TextField(controller: c, autofocus: true, textCapitalization: TextCapitalization.words, decoration: const InputDecoration(hintText: 'City or town name')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(ctx, c.text.trim()), child: const Text('Use this city')),
        ],
      ),
    );
    c.dispose();
    if (typed != null && typed.length >= 2) {
      setState(() {
        _city = typed;
        _rev++;
      });
    } else {
      setState(() => _rev++);
    }
    _emit();
  }

  @override
  Widget build(BuildContext context) {
    final cities = _state == null ? const <String>[] : (ref.watch(citiesProvider(_state!)).value ?? kIndiaStates[_state] ?? const <String>[]);
    final options = [if (_city != null && !cities.contains(_city)) _city!, ...cities, _other];
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      AppTextField(
        label: widget.labels.length > 2 ? widget.labels[2] : 'PIN code',
        optional: true,
        controller: _pin,
        keyboardType: TextInputType.number,
        inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(6)],
        hint: 'Fills state and city — e.g. 110020',
        onChanged: _lookup,
      ),
      if (_pinNote != null)
        Padding(
          padding: const EdgeInsets.only(top: 0, bottom: Space.sm),
          child: Text(_pinNote!, style: TextStyle(fontSize: 12.5, color: _pinOk ? AppColors.success : Colors.red.shade700)),
        ),
      SelectField<String>(
        key: ValueKey('${widget.labels[0]}-$_rev'),
        label: widget.labels[0],
        options: kStateNames,
        display: (s) => s,
        initialValue: _state,
        validator: (v) => v == null ? 'Select a state' : null,
        onChanged: (s) {
          setState(() {
            _state = s;
            _city = null;
            _pin.clear();
            _pinOk = false;
            _pinNote = null;
            _rev++;
          });
          _emit();
        },
      ),
      SelectField<String>(
        key: ValueKey('${widget.labels[1]}-$_state-$_rev-${cities.length}'),
        label: widget.labels[1],
        options: options,
        display: (s) => s,
        initialValue: _city,
        enabled: _state != null,
        hint: _state == null ? 'Select a state first' : 'Select or type a city',
        validator: (v) => (v == null || v == _other) ? 'Select a city' : null,
        onChanged: (c) {
          if (c == _other) {
            _typeCity();
            return;
          }
          setState(() => _city = c);
          _emit();
        },
      ),
    ]);
  }
}
