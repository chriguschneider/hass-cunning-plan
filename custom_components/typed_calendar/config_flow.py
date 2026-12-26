"""Config flow for Typed Calendar."""

from __future__ import annotations

from typing import Any

import voluptuous as vol
from homeassistant.config_entries import ConfigFlow, ConfigFlowResult

from .const import DOMAIN


class TypedCalendarConfigFlow(ConfigFlow, domain=DOMAIN):
    """Create the single entry; types and calendars are its subentries."""

    VERSION = 1

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Confirm the setup. There is nothing to ask at this level."""
        if user_input is not None:
            return self.async_create_entry(title="Typed Calendar", data={})
        return self.async_show_form(step_id="user", data_schema=vol.Schema({}))
