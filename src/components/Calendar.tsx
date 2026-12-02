import { useEffortumStore } from "@/store";
import { Indicator } from "@mantine/core";
import { DatePicker, DatePickerProps } from "@mantine/dates";
import dayjs from "dayjs";
import isToday from "dayjs/plugin/isToday";
import { useEffect } from "react";

dayjs.extend(isToday);

export function Calendar() {
  const selectedDateRange = useEffortumStore(
    (state) => state.selectedDateRange,
  );
  const setSelectedDateRange = useEffortumStore(
    (state) => state.setSelectedDateRange,
  );
  const selectDateRange = useEffortumStore((state) => state.selectDateRange);

  useEffect(() => {
    const today = dayjs().format("YYYY-MM-DD");
    setSelectedDateRange([today, today]);
  }, [setSelectedDateRange]);

  const handleDateChange = (value: [string | null, string | null]) => {
    void selectDateRange(value || [null, null]);
  };

  const dayRenderer: DatePickerProps["renderDay"] = (date) => {
    const day = dayjs(date).date();
    return (
      <Indicator
        size={6}
        position="bottom-center"
        color="green"
        disabled={!dayjs(date).isToday()}
      >
        <div>{day}</div>
      </Indicator>
    );
  };

  return (
    <DatePicker
      type="range"
      allowSingleDateInRange
      value={selectedDateRange}
      onChange={handleDateChange}
      size="xs"
      renderDay={dayRenderer}
      getDayProps={(date) => ({
        "data-testid": `summary-date-day-${dayjs(date).format("YYYY-MM-DD")}`,
      })}
      data-testid="summary-date-picker"
    />
  );
}
