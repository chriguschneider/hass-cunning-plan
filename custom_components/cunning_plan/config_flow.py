"""Config flow for Cunning Plan.

The entry itself holds nothing; event types and calendars are its subentries
(ADR-0003), each with an add and a reconfigure step.
"""

from __future__ import annotations

import logging
from collections.abc import Iterable, Mapping
from types import MappingProxyType
from typing import Any

import voluptuous as vol
from homeassistant.config_entries import (
    ConfigEntry,
    ConfigFlow,
    ConfigFlowResult,
    ConfigSubentry,
    ConfigSubentryFlow,
    OptionsFlow,
    SubentryFlowResult,
)
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.selector import (
    BooleanSelector,
    ColorRGBSelector,
    EntitySelector,
    EntitySelectorConfig,
    IconSelector,
    ObjectSelector,
    ObjectSelectorConfig,
    SelectOptionDict,
    SelectSelector,
    SelectSelectorConfig,
    SelectSelectorMode,
    TextSelector,
    TextSelectorConfig,
)
from homeassistant.helpers.translation import async_get_translations
from homeassistant.util import slugify

from .const import (
    CONF_AUTO_DONE,
    CONF_COLOR,
    CONF_DAILY_ROUTINE,
    CONF_DEFAULT_TYPE,
    CONF_FIELDS,
    CONF_ICON,
    CONF_KEY,
    CONF_KIND,
    CONF_NAME,
    CONF_OPTIONS,
    CONF_PERSON,
    CONF_PRESENCE,
    CONF_SIDEBAR,
    CONF_SIDEBAR_TITLE,
    CONF_STORAGE_KEY,
    CONF_TYPES,
    DEFAULT_SIDEBAR,
    DOMAIN,
    FIELD_KINDS,
    KIND_CHOICE,
    KIND_TEXT,
    LOCAL_CALENDAR_DOMAIN,
    SUBENTRY_CALENDAR,
    SUBENTRY_EVENT_TYPE,
)
from .importer import async_import, source_path
from .model import TYPE_PRESENCE_VALUES
from .store import CalendarFileError, calendar_path

_LOGGER = logging.getLogger(__name__)

# Form field of the import step; not stored.
CONF_SOURCE = "source"


def field_rows_selector(labels: Mapping[str, str]) -> ObjectSelector:
    """The field rows editor, with the kind options labelled explicitly.

    The object selector's dialog does not pass `localizeValue` to its nested
    form, so a `translation_key` on the kind select is never resolved there.
    """
    return ObjectSelector(
        ObjectSelectorConfig(
            multiple=True,
            label_field=CONF_NAME,
            description_field=CONF_KEY,
            translation_key="field_rows",
            fields={
                CONF_NAME: {"selector": TextSelector(), "required": True},
                CONF_KIND: {
                    "selector": SelectSelector(
                        SelectSelectorConfig(
                            options=[
                                SelectOptionDict(
                                    value=kind, label=labels.get(kind, kind)
                                )
                                for kind in FIELD_KINDS
                            ],
                            mode=SelectSelectorMode.DROPDOWN,
                        )
                    ),
                    "required": True,
                },
                CONF_OPTIONS: {
                    "selector": TextSelector(TextSelectorConfig(multiple=True))
                },
                # Empty on a new row: the key is generated from the name then.
                CONF_KEY: {"selector": TextSelector()},
            },
        )
    )


async def async_field_kind_labels(hass: HomeAssistant) -> dict[str, str]:
    """Kind labels in the user's language; a missing one falls back to the value."""
    translations = await async_get_translations(
        hass, hass.config.language, "selector", [DOMAIN]
    )
    prefix = f"component.{DOMAIN}.selector.field_kind.options."
    return {
        kind: translations[prefix + kind]
        for kind in FIELD_KINDS
        if prefix + kind in translations
    }


class CunningPlanConfigFlow(ConfigFlow, domain=DOMAIN):
    """Create the single entry; types and calendars are its subentries."""

    VERSION = 1

    @classmethod
    @callback
    def async_get_supported_subentry_types(
        cls, config_entry: ConfigEntry
    ) -> dict[str, type[ConfigSubentryFlow]]:
        """Event types and calendars are added on the integration page."""
        return {
            SUBENTRY_EVENT_TYPE: EventTypeSubentryFlow,
            SUBENTRY_CALENDAR: CalendarSubentryFlow,
        }

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Confirm the setup. There is nothing to ask at this level."""
        if user_input is not None:
            return self.async_create_entry(title="Cunning Plan", data={})
        return self.async_show_form(step_id="user", data_schema=vol.Schema({}))

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        """The page in the sidebar (ADR-0010)."""
        return CunningPlanOptionsFlow()


class CunningPlanOptionsFlow(OptionsFlow):
    """Whether and under which name the page shows in the sidebar."""

    async def async_step_init(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """One form; an empty name means the translated "Calendar"."""
        options = self.config_entry.options
        if user_input is not None:
            title = user_input.get(CONF_SIDEBAR_TITLE)
            return self.async_create_entry(
                data={
                    # Options added later must survive a save of this form.
                    **options,
                    CONF_SIDEBAR: bool(user_input.get(CONF_SIDEBAR, DEFAULT_SIDEBAR)),
                    CONF_SIDEBAR_TITLE: title.strip() if isinstance(title, str) else "",
                }
            )
        return self.async_show_form(
            step_id="init",
            data_schema=vol.Schema(
                {
                    vol.Required(
                        CONF_SIDEBAR,
                        default=bool(options.get(CONF_SIDEBAR, DEFAULT_SIDEBAR)),
                    ): BooleanSelector(),
                    # Optional: it may stay empty (AGENTS.md pitfalls).
                    vol.Optional(
                        CONF_SIDEBAR_TITLE,
                        description={
                            "suggested_value": options.get(CONF_SIDEBAR_TITLE, "")
                        },
                    ): TextSelector(),
                }
            ),
        )


class EventTypeSubentryFlow(ConfigSubentryFlow):
    """Add or change an event type and its fields."""

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> SubentryFlowResult:
        """Add an event type; its key is generated from the name."""
        errors: dict[str, str] = {}
        if user_input is not None:
            data, errors = _event_type_data(user_input)
            if not errors:
                taken = {
                    sub.data.get(CONF_KEY)
                    for sub in self._get_entry().subentries.values()
                    if sub.subentry_type == SUBENTRY_EVENT_TYPE
                }
                data = {CONF_KEY: unique_key(data[CONF_NAME], taken, "type"), **data}
                return self.async_create_entry(title=data[CONF_NAME], data=data)
        return self.async_show_form(
            step_id="user",
            data_schema=self.add_suggested_values_to_schema(
                _event_type_schema(await async_field_kind_labels(self.hass)),
                user_input or {},
            ),
            errors=errors,
        )

    async def async_step_reconfigure(
        self, user_input: dict[str, Any] | None = None
    ) -> SubentryFlowResult:
        """Change an event type; its key stays (ADR-0003)."""
        subentry = self._get_reconfigure_subentry()
        errors: dict[str, str] = {}
        if user_input is not None:
            data, errors = _event_type_data(user_input)
            # A row that arrives with a key nobody stored has had its key typed
            # over; a new row comes without one and is given one from its name.
            stored = {field[CONF_KEY] for field in subentry.data.get(CONF_FIELDS, [])}
            if not errors and any(
                (key := slugify(field.get(CONF_KEY) or "")) and key not in stored
                for field in user_input.get(CONF_FIELDS) or []
            ):
                errors = {CONF_FIELDS: "field_key_changed"}
            if not errors:
                data = {CONF_KEY: subentry.data[CONF_KEY], **data}
                return self.async_update_and_abort(
                    self._get_entry(), subentry, title=data[CONF_NAME], data=data
                )
            suggested: Mapping[str, Any] = user_input
        else:
            suggested = _event_type_form_values(subentry.data)
        return self.async_show_form(
            step_id="reconfigure",
            data_schema=self.add_suggested_values_to_schema(
                _event_type_schema(await async_field_kind_labels(self.hass)), suggested
            ),
            errors=errors,
            description_placeholders={CONF_KEY: subentry.data[CONF_KEY]},
        )


class CalendarSubentryFlow(ConfigSubentryFlow):
    """Add or change a calendar."""

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> SubentryFlowResult:
        """Offer the import next to an empty calendar, if there is a source."""
        if not self._local_calendars():
            return await self.async_step_calendar()
        return self.async_show_menu(
            step_id="user", menu_options=["calendar", "from_local"]
        )

    async def async_step_calendar(
        self, user_input: dict[str, Any] | None = None
    ) -> SubentryFlowResult:
        """Add an empty calendar; the entity appears once the entry reloads."""
        errors: dict[str, str] = {}
        if user_input is not None:
            data, errors = _calendar_data(user_input)
            if not errors:
                return self.async_create_entry(title=data[CONF_NAME], data=data)
        return self.async_show_form(
            step_id="calendar",
            data_schema=self.add_suggested_values_to_schema(
                self._schema(()), user_input or {}
            ),
            errors=errors,
        )

    async def async_step_from_local(
        self, user_input: dict[str, Any] | None = None
    ) -> SubentryFlowResult:
        """Copy a loaded Local Calendar into a new calendar.

        The subentry is added here, not by ``async_create_entry``, because the
        file is named after the subentry id and has to exist before the entry
        reloads. Nothing is created if the source cannot be read.
        """
        sources = self._local_calendars()
        errors: dict[str, str] = {}
        if user_input is not None:
            source = sources.get(user_input.get(CONF_SOURCE))
            data, errors = _calendar_data(user_input)
            if source is None:
                errors[CONF_SOURCE] = "source_not_found"
            if not errors:
                assert source is not None
                subentry = ConfigSubentry(
                    data=MappingProxyType(data),
                    subentry_type=SUBENTRY_CALENDAR,
                    title=data[CONF_NAME],
                    unique_id=None,
                )
                try:
                    count = await async_import(
                        self.hass,
                        source_path(self.hass, source),
                        calendar_path(self.hass, subentry.subentry_id),
                        data.get(CONF_DEFAULT_TYPE),
                    )
                except (CalendarFileError, OSError) as err:
                    _LOGGER.warning("Cannot import %s: %s", source.title, err)
                    errors[CONF_SOURCE] = "cannot_read_source"
                else:
                    self.hass.config_entries.async_add_subentry(
                        self._get_entry(), subentry
                    )
                    return self.async_abort(
                        reason="imported",
                        description_placeholders={"count": str(count)},
                    )
        options = [
            SelectOptionDict(value=entry_id, label=entry.title)
            for entry_id, entry in sources.items()
        ]
        schema = vol.Schema(
            {
                vol.Required(CONF_SOURCE): SelectSelector(
                    SelectSelectorConfig(
                        options=options, mode=SelectSelectorMode.DROPDOWN
                    )
                ),
                **self._schema(()).schema,
            }
        )
        suggested: dict[str, Any] = (
            {CONF_SOURCE: options[0]["value"], CONF_NAME: options[0]["label"]}
            if len(options) == 1
            else {}
        )
        return self.async_show_form(
            step_id="from_local",
            data_schema=self.add_suggested_values_to_schema(
                schema, user_input or suggested
            ),
            errors=errors,
        )

    def _local_calendars(self) -> dict[str, ConfigEntry]:
        """The loaded Local Calendar entries by entry id."""
        return {
            entry.entry_id: entry
            for entry in self.hass.config_entries.async_loaded_entries(
                LOCAL_CALENDAR_DOMAIN
            )
            if CONF_STORAGE_KEY in entry.data
        }

    async def async_step_reconfigure(
        self, user_input: dict[str, Any] | None = None
    ) -> SubentryFlowResult:
        """Change a calendar; its entity and file belong to the subentry id."""
        subentry = self._get_reconfigure_subentry()
        errors: dict[str, str] = {}
        if user_input is not None:
            data, errors = _calendar_data(user_input)
            if not errors:
                return self.async_update_and_abort(
                    self._get_entry(), subentry, title=data[CONF_NAME], data=data
                )
            suggested: Mapping[str, Any] = user_input
        else:
            suggested = _calendar_form_values(subentry.data)
        stored = [*subentry.data.get(CONF_TYPES, [])]
        if default := subentry.data.get(CONF_DEFAULT_TYPE):
            stored.append(default)
        return self.async_show_form(
            step_id="reconfigure",
            data_schema=self.add_suggested_values_to_schema(
                self._schema(stored), suggested
            ),
            errors=errors,
        )

    def _schema(self, stored_keys: Iterable[str]) -> vol.Schema:
        """Build the form; the type lists offer every event type by name.

        A stored key whose type was deleted stays selectable under its raw
        key (ADR-0003), so the form can still be submitted unchanged.
        """
        names = {
            sub.data[CONF_KEY]: sub.data.get(CONF_NAME, sub.title)
            for sub in self._get_entry().subentries.values()
            if sub.subentry_type == SUBENTRY_EVENT_TYPE and CONF_KEY in sub.data
        }
        for key in stored_keys:
            names.setdefault(key, key)
        options = [
            SelectOptionDict(value=key, label=name) for key, name in names.items()
        ]
        return vol.Schema(
            {
                vol.Required(CONF_NAME): TextSelector(),
                vol.Optional(CONF_TYPES): SelectSelector(
                    SelectSelectorConfig(
                        options=options,
                        multiple=True,
                        mode=SelectSelectorMode.DROPDOWN,
                    )
                ),
                vol.Optional(CONF_DEFAULT_TYPE): SelectSelector(
                    SelectSelectorConfig(
                        options=options, mode=SelectSelectorMode.DROPDOWN
                    )
                ),
                vol.Optional(CONF_PERSON): EntitySelector(
                    EntitySelectorConfig(domain="person")
                ),
                vol.Optional(CONF_COLOR): ColorRGBSelector(),
                vol.Optional(CONF_ICON): IconSelector(),
            }
        )


def _event_type_schema(kind_labels: Mapping[str, str]) -> vol.Schema:
    return vol.Schema(
        {
            vol.Required(CONF_NAME): TextSelector(),
            vol.Optional(CONF_ICON): IconSelector(),
            vol.Optional(CONF_COLOR): ColorRGBSelector(),
            vol.Optional(CONF_AUTO_DONE, default=False): BooleanSelector(),
            vol.Optional(CONF_DAILY_ROUTINE, default=False): BooleanSelector(),
            vol.Optional(CONF_PRESENCE): SelectSelector(
                SelectSelectorConfig(
                    options=sorted(TYPE_PRESENCE_VALUES),
                    translation_key="presence",
                    mode=SelectSelectorMode.DROPDOWN,
                )
            ),
            vol.Optional(CONF_FIELDS): field_rows_selector(kind_labels),
        }
    )


def _event_type_data(
    user_input: Mapping[str, Any],
) -> tuple[dict[str, Any], dict[str, str]]:
    """Turn the form into subentry data without the type key, or errors."""
    fields, error = clean_fields(user_input.get(CONF_FIELDS) or [])
    if error:
        return {}, {CONF_FIELDS: error}
    data: dict[str, Any] = {CONF_NAME: user_input[CONF_NAME].strip()}
    if icon := user_input.get(CONF_ICON):
        data[CONF_ICON] = icon
    if (color := user_input.get(CONF_COLOR)) is not None:
        data[CONF_COLOR] = rgb_to_hex(color)
    data[CONF_AUTO_DONE] = bool(user_input.get(CONF_AUTO_DONE))
    data[CONF_DAILY_ROUTINE] = bool(user_input.get(CONF_DAILY_ROUTINE))
    # A cleared field is absent from the input: the type says nothing.
    if presence := user_input.get(CONF_PRESENCE):
        data[CONF_PRESENCE] = presence
    data[CONF_FIELDS] = fields
    return data, {}


def _event_type_form_values(data: Mapping[str, Any]) -> dict[str, Any]:
    """Stored data as the form shows it: the color as RGB."""
    values = dict(data)
    if color := data.get(CONF_COLOR):
        values[CONF_COLOR] = hex_to_rgb(color)
    return values


def _calendar_data(
    user_input: Mapping[str, Any],
) -> tuple[dict[str, Any], dict[str, str]]:
    """Turn the form into subentry data, or errors."""
    types = list(dict.fromkeys(user_input.get(CONF_TYPES) or []))
    default = user_input.get(CONF_DEFAULT_TYPE) or None
    # An empty list allows every type, so any default is allowed then.
    if default and types and default not in types:
        return {}, {CONF_DEFAULT_TYPE: "default_type_not_allowed"}
    data: dict[str, Any] = {CONF_NAME: user_input[CONF_NAME].strip(), CONF_TYPES: types}
    if default:
        data[CONF_DEFAULT_TYPE] = default
    # A cleared field is absent from the input and so from the data.
    if person := user_input.get(CONF_PERSON):
        data[CONF_PERSON] = person
    if (color := user_input.get(CONF_COLOR)) is not None:
        data[CONF_COLOR] = rgb_to_hex(color)
    if icon := user_input.get(CONF_ICON):
        data[CONF_ICON] = icon
    return data, {}


def _calendar_form_values(data: Mapping[str, Any]) -> dict[str, Any]:
    """Stored calendar data as the form shows it: the color as RGB."""
    return _event_type_form_values(data)


def clean_fields(
    rows: Iterable[Mapping[str, Any]],
) -> tuple[list[dict[str, Any]], str | None]:
    """Validate the field rows and give every new row a key.

    A row that comes back with its key keeps it, whatever its name is now
    (ADR-0003). Keys that are already there are collected first, so a
    generated key never takes one of them.
    """
    rows = list(rows)
    taken: set[str] = set()
    for row in rows:
        if key := slugify(row.get(CONF_KEY) or ""):
            if key in taken:
                return [], "duplicate_field_key"
            taken.add(key)

    fields: list[dict[str, Any]] = []
    for row in rows:
        name = (row.get(CONF_NAME) or "").strip()
        kind = row.get(CONF_KIND) or KIND_TEXT
        options = [
            text for option in row.get(CONF_OPTIONS) or [] if (text := option.strip())
        ]
        if kind == KIND_CHOICE and not options:
            return [], "choice_without_options"
        if not (key := slugify(row.get(CONF_KEY) or "")):
            key = unique_key(name, taken, "field")
            taken.add(key)
        fields.append(
            {
                CONF_KEY: key,
                CONF_NAME: name or key,
                CONF_KIND: kind,
                CONF_OPTIONS: options if kind == KIND_CHOICE else [],
            }
        )
    return fields, None


def unique_key(name: str, taken: Iterable[str | None], fallback: str) -> str:
    """Slug of the name, with ``_2``, ``_3`` ... if it is already taken."""
    taken = set(taken)
    base = slugify(name)
    # slugify returns "unknown" for a name without a single letter or digit.
    if not base or (base == "unknown" and "unknown" not in name.lower()):
        base = fallback
    key, number = base, 2
    while key in taken:
        key, number = f"{base}_{number}", number + 1
    return key


def rgb_to_hex(color: Iterable[int]) -> str:
    """``[255, 136, 0]`` -> ``#ff8800``."""
    return "#" + "".join(f"{max(0, min(255, int(c))):02x}" for c in color)


def hex_to_rgb(color: str) -> list[int]:
    """``#ff8800`` -> ``[255, 136, 0]``."""
    return [int(color[i : i + 2], 16) for i in (1, 3, 5)]
