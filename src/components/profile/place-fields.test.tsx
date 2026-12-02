import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PlaceFields, type PlaceLabels } from "./place-fields";

const labels = new Proxy({} as PlaceLabels, {
  get: (_target, key) =>
    key === "educationTypes"
      ? { school: "School", university: "University", gap_year: "Gap year" }
      : String(key),
});

const chilonzor = {
  id: "1726294",
  region: "tashkent-city",
  kind: "district" as const,
  name: { uz: "Chilonzor tumani", ru: "Чиланзарский район", en: "Chilonzor District" },
};

const mirobod = {
  ...chilonzor,
  id: "1726273",
  name: { uz: "Mirobod tumani", ru: "Мирабадский район", en: "Mirobod District" },
};

const university = {
  id: "university-q1",
  type: "university" as const,
  region: "tashkent-city",
  districtId: null,
  name: { uz: "Universitet", ru: "Университет", en: "University One" },
};

const value = {
  region: "tashkent-city",
  districtId: "1726294",
  mahallaId: "",
  educationType: "university",
  institutionId: "university-q1",
  gradeYear: "2",
};

function setup(
  unavailable?: React.ReactNode,
  place = value,
  onChange: (patch: Partial<typeof value>) => void = () => {},
) {
  return render(
    <form aria-label="place">
      <PlaceFields
        idPrefix="p"
        value={place}
        onChange={onChange}
        errors={{}}
        regions={[{ value: "tashkent-city", label: "Tashkent city" }]}
        districts={[chilonzor]}
        universities={[university]}
        initialInstitution={null}
        locale="en"
        labels={labels}
        unavailable={unavailable}
      />
    </form>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("PlaceFields", () => {
  it("ends the school list with the district's other school", async () => {
    const school = {
      id: "school-1726294-5",
      type: "school",
      region: "tashkent-city",
      districtId: "1726294",
      name: { uz: "5-son maktab", ru: "Школа № 5", en: "School No. 5" },
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ items: [school] })),
    );
    setup(undefined, {
      ...value,
      educationType: "school",
      institutionId: "",
      gradeYear: "",
    });

    await userEvent.click(document.getElementById("p-institutionId")!);
    const listbox = await screen.findByRole("listbox");
    await within(listbox).findByText("School No. 5");

    expect(
      within(listbox)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["School No. 5", "Other school"]);

    await userEvent.type(
      screen.getByRole("combobox", { name: "institutionSearch" }),
      "nothing like it",
    );
    expect(
      within(screen.getByRole("listbox"))
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Other school"]);
    expect(screen.getByText("schoolEmpty")).toBeInTheDocument();
  });

  it("ends the university list with the region's other university", async () => {
    setup(undefined, { ...value, institutionId: "" });

    await userEvent.click(document.getElementById("p-institutionId")!);
    const listbox = await screen.findByRole("listbox");
    expect(
      within(listbox)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["University OneTashkent city", "Other university"]);

    await userEvent.type(
      screen.getByRole("combobox", { name: "institutionSearch" }),
      "nothing like it",
    );
    expect(
      within(screen.getByRole("listbox"))
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Other university"]);
    expect(screen.getByText("universityEmpty")).toBeInTheDocument();
  });

  it("lists the district's mahallas, ends with the other mahalla and says it stays private", async () => {
    const fetch = vi.fn(async (url: string) =>
      Response.json({
        items: url.includes("mahallas")
          ? [
              {
                id: "mahalla-4021",
                districtId: "1726273",
                name: {
                  uz: "Bunyodkor MFY",
                  ru: "Bunyodkor MFY",
                  en: "Bunyodkor MFY",
                },
              },
            ]
          : [],
      }),
    );
    vi.stubGlobal("fetch", fetch);
    const onChange = vi.fn();
    render(
      <PlaceFields
        idPrefix="p"
        value={{ ...value, districtId: mirobod.id }}
        onChange={onChange}
        errors={{}}
        regions={[{ value: "tashkent-city", label: "Tashkent city" }]}
        districts={[chilonzor, mirobod]}
        universities={[university]}
        initialInstitution={null}
        locale="en"
        labels={labels}
      />,
    );

    expect(screen.getByText("mahallaPrivate")).toBeInTheDocument();
    await userEvent.click(document.getElementById("p-mahallaId")!);
    const listbox = await screen.findByRole("listbox");
    await within(listbox).findByText("Bunyodkor MFY");
    expect(fetch).toHaveBeenCalledWith("/api/directories/mahallas?district=1726273");
    expect(
      within(listbox)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Bunyodkor MFY", "Other mahalla"]);

    await userEvent.click(within(listbox).getByText("Bunyodkor MFY"));
    expect(onChange).toHaveBeenCalledWith({ mahallaId: "mahalla-4021" });
  });

  it("names the stored mahalla before the list arrives and keeps the mahalla off without a district", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise(() => {})),
    );
    const { unmount } = render(
      <PlaceFields
        idPrefix="p"
        value={{ ...value, mahallaId: "mahalla-4021" }}
        onChange={() => {}}
        errors={{}}
        regions={[{ value: "tashkent-city", label: "Tashkent city" }]}
        districts={[chilonzor]}
        universities={[university]}
        initialInstitution={null}
        initialMahalla={{
          id: "mahalla-4021",
          name: { uz: "Bunyodkor MFY", ru: "Bunyodkor MFY", en: "Bunyodkor MFY" },
        }}
        locale="en"
        labels={labels}
      />,
    );
    expect(document.getElementById("p-mahallaId")).toHaveTextContent("Bunyodkor MFY");
    unmount();

    setup(undefined, { ...value, districtId: "" });
    expect(document.getElementById("p-mahallaId")).toBeDisabled();
    expect(screen.getAllByText("mahallaNeedsDistrict").length).toBeGreaterThan(0);
    expect(screen.getAllByText("mahallaPrivate").length).toBeGreaterThan(0);
  });

  it("forgets the mahalla when another district is chosen", async () => {
    const onChange = vi.fn();
    const yunusobod = {
      ...chilonzor,
      id: "1726266",
      name: {
        uz: "Yunusobod tumani",
        ru: "Юнусабадский район",
        en: "Yunusobod District",
      },
    };
    render(
      <PlaceFields
        idPrefix="p"
        value={{ ...value, mahallaId: "mahalla-4021" }}
        onChange={onChange}
        errors={{}}
        regions={[{ value: "tashkent-city", label: "Tashkent city" }]}
        districts={[chilonzor, yunusobod]}
        universities={[university]}
        initialInstitution={null}
        locale="en"
        labels={labels}
      />,
    );

    await userEvent.click(document.getElementById("p-districtId")!);
    await userEvent.click(
      within(await screen.findByRole("listbox")).getByText("Yunusobod District"),
    );
    expect(onChange).toHaveBeenCalledWith({ districtId: "1726266", mahallaId: "" });
  });

  it("shows only where the volunteer lives, or only where they study, when asked for one part", () => {
    const { unmount } = render(
      <PlaceFields
        idPrefix="p"
        value={value}
        onChange={() => {}}
        errors={{}}
        regions={[{ value: "tashkent-city", label: "Tashkent city" }]}
        districts={[chilonzor]}
        universities={[university]}
        initialInstitution={null}
        locale="en"
        labels={labels}
        part="home"
      />,
    );
    expect(document.getElementById("p-region")).not.toBeNull();
    expect(document.getElementById("p-mahallaId")).not.toBeNull();
    expect(screen.queryByRole("radio")).toBeNull();
    expect(document.getElementById("p-institutionId")).toBeNull();
    unmount();

    render(
      <PlaceFields
        idPrefix="p"
        value={value}
        onChange={() => {}}
        errors={{}}
        regions={[{ value: "tashkent-city", label: "Tashkent city" }]}
        districts={[chilonzor]}
        universities={[university]}
        initialInstitution={null}
        locale="en"
        labels={labels}
        part="study"
      />,
    );
    expect(document.getElementById("p-region")).toBeNull();
    expect(document.getElementById("p-mahallaId")).toBeNull();
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    expect(document.getElementById("p-institutionId")).not.toBeNull();
  });

  it("names the chosen other university", () => {
    setup(undefined, { ...value, institutionId: "university-tashkent-city-other" });

    expect(document.getElementById("p-institutionId")).toHaveTextContent(
      "Other university",
    );
  });

  it("credits the directory sources beside the institution", () => {
    setup();

    expect(screen.getByRole("link", { name: "attribution" })).toHaveAttribute(
      "href",
      "https://www.openstreetmap.org/copyright",
    );
  });

  it("keeps the saved place and shows the load error when the lists are unavailable", () => {
    setup(<p role="alert">Lists unavailable</p>);

    expect(screen.getByRole("alert")).toHaveTextContent("Lists unavailable");
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByRole("radio")).toBeNull();
    const data = new FormData(
      screen.getByRole("form", { name: "place" }) as HTMLFormElement,
    );
    expect(Object.fromEntries(data)).toEqual(value);
  });
});
