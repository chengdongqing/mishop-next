import { AdminSearchGlyph } from "@/components/admin/search-icon";
import { LocationIcon } from "@/components/icons/customization/common/LocationIcon";
import { MapboxSearchPlace } from "@pod/types/artwork";
import { searchMapboxPlaces } from "@pod/utils/mapbox";
import { useRequest } from "ahooks";
import { AutoComplete } from "antd";
import { useEffect, useState } from "react";

interface SearchInputProps {
  open?: boolean;
  placeholder?: string;
  onChange: (location: MapboxSearchPlace) => void;
  defaultValue?: string;
}

/**
 * 搜索框组件
 */
export default function SearchInput({
  open,
  placeholder,
  onChange,
  defaultValue,
}: SearchInputProps) {
  const [query, setQuery] = useState(defaultValue);
  const [options, setOptions] = useState<MapboxSearchPlace[]>([]);

  useEffect(() => {
    if (open && defaultValue) {
      setQuery(defaultValue);
    }
  }, [open]);

  const { run: handleSearch, cancel } = useRequest(
    async () => {
      cancel();
      if (!query) {
        setOptions([]);
        return;
      }

      const items = await searchMapboxPlaces(query, {
        language: window.phpData?.lang,
      });
      setOptions(items);
    },
    {
      debounceWait: 200,
    },
  );

  return (
    <AutoComplete
      value={query}
      onChange={setQuery}
      options={options}
      className={"admin-search-control w-full"}
      prefix={
        <div className={"flex items-center"}>
          <AdminSearchGlyph classic={<LocationIconColored />} />
        </div>
      }
      allowClear
      onSearch={handleSearch}
      placeholder={placeholder}
      optionRender={(option) => {
        const item = option.data;

        return (
          <div
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                e.preventDefault();
                e.stopPropagation();
                e.currentTarget.click();
              }
            }}
            onClick={() => {
              onChange(item);
              setQuery(item.place_name);
            }}
          >
            <div className={"font-bold"}>{item.text}</div>
            <div className={"text-[12px]"}>{item.place_name}</div>
          </div>
        );
      }}
    />
  );
}

export const LocationIconColored = () => (
  <LocationIcon style={{ color: "var(--color-primary1)" }} />
);
