import React from 'react';
import DOMPurify from 'dompurify';
import { formatDateId } from '../api/client';
import type {
  Letterhead,
  LetterPageConfig,
  LetterSignerItem,
  LetterTableData,
  OutgoingLetter,
  SchoolSettings,
} from '../types';

interface LetterheadPreviewProps {
  letter: Partial<OutgoingLetter>;
  settings: SchoolSettings;
  letterhead?: Letterhead | null;
  previewNumber?: string;
}

function getPaperMetrics(pageCfg?: LetterPageConfig | null, fallbackSize?: string) {
  const size = pageCfg?.paperSize || fallbackSize || 'A4';
  const landscape = pageCfg?.orientation === 'landscape';
  let wMm = 210;
  let hMm = 297;
  if (size === 'F4') {
    wMm = 215;
    hMm = 330;
  } else if (size === 'Legal') {
    wMm = 216;
    hMm = 356;
  } else if (size === 'Custom') {
    wMm = pageCfg?.customWidthMm || 215;
    hMm = pageCfg?.customHeightMm || 330;
  }
  return landscape ? { widthMm: hMm, heightMm: wMm } : { widthMm: wMm, heightMm: hMm };
}

function renderKopBlock(letterhead: Letterhead | null | undefined, settings: SchoolSettings) {
  const lh = letterhead;
  const isCustomKop = lh
    ? lh.mode === 'custom_image' && Boolean(lh.custom_image_path)
    : settings.kop_mode === 'custom_image' && Boolean(settings.kop_custom_image_path);

  if (isCustomKop) {
    const src = (lh ? lh.custom_image_path : settings.kop_custom_image_path) || '/assets/logo-jaya-raya.jpg';
    return (
      <div className="mb-5">
        <img src={src} alt="Kop Surat Sekolah" className="w-full max-h-40 object-contain" />
      </div>
    );
  }

  const leftSrc = (lh ? lh.left_logo_path : settings.kop_logo_path) || '/assets/logo-jaya-raya.jpg';
  const rightSrc = (lh ? lh.right_logo_path : settings.logo_path) || '/assets/logo-jaya-raya.jpg';
  const showRightLogo = lh ? lh.show_right_logo === 1 : settings.kop_show_school_logo_right === '1';
  const showPostalRight = lh ? lh.show_postal_right === 1 : false;
  const showNpsn = lh ? lh.show_npsn === 1 : settings.kop_show_npsn === '1';
  const line1 = lh ? lh.line1 : settings.kop_line1 || 'PEMERINTAH PROVINSI DAERAH KHUSUS IBUKOTA JAKARTA';
  const line2 = lh ? lh.line2 : settings.kop_line2 || 'DINAS PENDIDIKAN';
  const line3 = lh ? lh.line3 : settings.kop_line3 || 'SD NEGERI DURI KOSAMBI 04 PG';
  const addr1 = lh ? lh.address_line1 : settings.kop_address_line1 || 'Jalan Raya Duri Kosambi No.34 Rt. 010/02 Kel. Duri Kosambi';
  const addr2 = lh ? lh.address_line2 : settings.kop_address_line2 || 'Kec. Cengkareng Jakarta Barat 11750';
  const phone = lh ? lh.phone : settings.phone || '(021) 38764245';
  const email = lh ? lh.email : settings.email || 'sekdasneg04@gmail.com';
  const postalCode = lh?.postal_code || '11750';
  const ruleStyle = lh?.rule_style || 'triple';
  const fontFamily =
    lh?.font_family === 'sans'
      ? 'Arial, Helvetica, sans-serif'
      : '"Times New Roman", Times, Georgia, serif';

  return (
    <div className="mb-3" style={{ fontFamily }}>
      <div className="relative flex items-center min-h-[88px]">
        <div className="shrink-0 w-[64px] mr-3">
          <img src={leftSrc} alt="Logo Jaya Raya" className="w-[62px] h-[74px] object-contain" />
        </div>

        <div className="flex-1 text-center leading-tight">
          <div className="text-[11.5px] tracking-normal uppercase whitespace-nowrap">{line1}</div>
          {line2 && <div className="text-[12px] tracking-wide uppercase">{line2}</div>}
          <div className="text-[19px] font-bold tracking-tight uppercase mt-0.5">{line3}</div>
          <div className="text-[12px] mt-0.5">{addr1}</div>
          {addr2 && <div className="text-[12px]">{addr2}</div>}
          {(phone || email) && (
            <div className="text-[12px]">
              {phone ? `Telp. ${phone}` : ''}
              {phone && email ? ' ' : ''}
              {email ? `email : ${email}` : ''}
            </div>
          )}
          {showNpsn && <div className="text-[11.5px] font-semibold">NPSN : {settings.npsn || '20202080'}</div>}
        </div>

        {showRightLogo && (
          <div className="shrink-0 w-[64px] ml-3 flex justify-end">
            <img src={rightSrc} alt="Logo Sekolah" className="w-[60px] h-[68px] object-contain" />
          </div>
        )}
      </div>

      {showPostalRight && (
        <div className="text-right text-[11px] font-bold tracking-wide mt-0.5">KODE POS {postalCode}</div>
      )}

      {ruleStyle === 'single' ? (
        <div className="mt-1.5 border-t-[2px] border-black" />
      ) : ruleStyle === 'double' ? (
        <div className="mt-1.5 space-y-[2px]">
          <div className="border-t-[2px] border-black" />
          <div className="border-t border-black" />
        </div>
      ) : (
        <div className="mt-1.5 space-y-[2px]">
          <div className="border-t border-black" />
          <div className="border-t-[2.5px] border-black" />
          <div className="border-t border-black" />
        </div>
      )}
    </div>
  );
}

function renderLetterTable(tableData: LetterTableData) {
  const borderMode = tableData.borderStyle || 'solid';
  const cellBorderClass =
    borderMode === 'none'
      ? 'border-0'
      : borderMode === 'minimal'
        ? 'border-b border-black'
        : 'border border-black';
  const tableBorderClass = borderMode === 'solid' ? 'border border-black' : '';
  const fontSize = `${tableData.fontSizePt ?? 9.5}pt`;
  const padPx = `${tableData.rowPaddingPx ?? 4}px`;

  const merges = tableData.mergedCells || [];
  const skipSet = new Set<string>();
  const mergeMap = new Map<string, { rowspan: number; colspan: number }>();
  for (const m of merges) {
    mergeMap.set(`${m.row}:${m.col}`, { rowspan: m.rowspan, colspan: m.colspan });
    for (let r = m.row; r < m.row + m.rowspan; r++) {
      for (let c = m.col; c < m.col + m.colspan; c++) {
        if (r === m.row && c === m.col) continue;
        skipSet.add(`${r}:${c}`);
      }
    }
  }

  const headerGroups = tableData.headerGroups || [];
  const hasGroups = headerGroups.length > 0;
  const headerGroupByStart = new Map(headerGroups.map((g) => [g.startCol, g]));
  const groupedCols: typeof tableData.columns = [];
  if (hasGroups) {
    let i = 0;
    while (i < tableData.columns.length) {
      const grp = headerGroupByStart.get(i);
      if (grp) {
        for (let k = 0; k < grp.colSpan && i + k < tableData.columns.length; k++) {
          groupedCols.push(tableData.columns[i + k]);
        }
        i += Math.max(1, grp.colSpan);
      } else {
        i += 1;
      }
    }
  }

  return (
    <div className="my-4">
      <table className={`w-full border-collapse leading-snug ${tableBorderClass}`} style={{ fontSize }}>
        <thead>
          <tr style={{ backgroundColor: tableData.headerBgColor || '#F1F5F9' }}>
            {tableData.showRowNumbers !== false && (
              <th
                rowSpan={hasGroups ? 2 : 1}
                className={`${cellBorderClass} px-2 text-center font-bold w-10`}
                style={{ paddingTop: padPx, paddingBottom: padPx }}
              >
                No
              </th>
            )}
            {(() => {
              const cells: React.ReactNode[] = [];
              let cIdx = 0;
              while (cIdx < tableData.columns.length) {
                const grp = hasGroups ? headerGroupByStart.get(cIdx) : undefined;
                if (grp) {
                  cells.push(
                    <th
                      key={`grp-${cIdx}`}
                      colSpan={grp.colSpan}
                      className={`${cellBorderClass} px-2 text-center font-bold`}
                      style={{ paddingTop: padPx, paddingBottom: padPx }}
                    >
                      {grp.label}
                    </th>,
                  );
                  cIdx += Math.max(1, grp.colSpan);
                } else {
                  const col = tableData.columns[cIdx];
                  cells.push(
                    <th
                      key={col.key}
                      rowSpan={hasGroups ? 2 : 1}
                      className={`${cellBorderClass} px-2 text-center font-bold`}
                      style={{
                        paddingTop: padPx,
                        paddingBottom: padPx,
                        width: tableData.widthMode === 'manual' && col.widthPercent ? `${col.widthPercent}%` : undefined,
                      }}
                    >
                      {col.label}
                    </th>,
                  );
                  cIdx += 1;
                }
              }
              return cells;
            })()}
          </tr>
          {hasGroups && groupedCols.length > 0 && (
            <tr style={{ backgroundColor: tableData.headerBgColor || '#F1F5F9' }}>
              {groupedCols.map((col) => (
                <th
                  key={`sub-${col.key}`}
                  className={`${cellBorderClass} px-2 text-center font-bold`}
                  style={{
                    paddingTop: padPx,
                    paddingBottom: padPx,
                    width: tableData.widthMode === 'manual' && col.widthPercent ? `${col.widthPercent}%` : undefined,
                  }}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          )}
        </thead>
        <tbody>
          {tableData.rows.map((row, idx) => (
            <tr key={idx}>
              {tableData.showRowNumbers !== false && (
                <td className={`${cellBorderClass} px-2 text-center`} style={{ paddingTop: padPx, paddingBottom: padPx }}>
                  {idx + 1}
                </td>
              )}
              {tableData.columns.map((col, cIdx) => {
                if (skipSet.has(`${idx}:${cIdx}`)) return null;
                const span = mergeMap.get(`${idx}:${cIdx}`);
                const st =
                  tableData.cellStyles?.[`${idx}:${cIdx}`] ||
                  tableData.cellStyles?.[`${idx}:${col.key}`] ||
                  {};
                const align = st.align || col.align || 'left';
                return (
                  <td
                    key={col.key}
                    rowSpan={span?.rowspan}
                    colSpan={span?.colspan}
                    className={`${cellBorderClass} px-2 ${span && span.rowspan > 1 ? 'align-middle' : 'align-top'}`}
                    style={{
                      paddingTop: padPx,
                      paddingBottom: padPx,
                      textAlign: align,
                      fontWeight: st.bold ? 700 : undefined,
                      fontStyle: st.italic ? 'italic' : undefined,
                      backgroundColor: st.bgColor || undefined,
                    }}
                  >
                    {row[col.key] || ''}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {tableData.rows.length > 16 && (
        <div className="no-print mt-1.5 text-[11px] font-sans text-slate-500 italic">
          Tabel berisi {tableData.rows.length} baris — pada PDF/cetak otomatis berlanjut ke halaman berikutnya dengan judul kolom berulang tanpa baris terpotong.
        </div>
      )}
    </div>
  );
}

function renderSignerBlock(
  signer: LetterSignerItem,
  letter: Partial<OutgoingLetter>,
  settings: SchoolSettings,
  formattedDate: string,
  centered = false,
) {
  const showStamp = Boolean(signer.showStamp) && letter.include_stamp === 1 && Boolean(settings.stamp_image_path);
  const showSig = Boolean(signer.showSignature) && letter.include_digital_signature === 1 && Boolean(settings.signature_image_path);

  return (
    <div key={signer.id} className={`text-[13.5px] leading-snug ${centered ? 'text-center mx-auto max-w-[300px]' : ''}`}>
      {(signer.extraTopLines || []).map((line, i) => (
        <div key={i}>{line}</div>
      ))}
      {signer.showDate && <div>{formattedDate}</div>}
      {signer.prefix && <div>{signer.prefix}</div>}
      <div className="whitespace-pre-line">{signer.title}</div>

      <div className={`relative h-[64px] my-1 flex items-center ${centered ? 'justify-center' : ''}`}>
        {showStamp && settings.stamp_image_path && (
          <img src={settings.stamp_image_path} alt="Stempel Sekolah" className="h-14 object-contain opacity-85 -ml-4" />
        )}
        {showSig && settings.signature_image_path && (
          <img src={settings.signature_image_path} alt="Tanda Tangan" className="h-12 object-contain ml-2" />
        )}
      </div>

      {signer.name ? (
        <div className="font-bold underline">{signer.name}</div>
      ) : (
        <div className="font-bold">........................................</div>
      )}
      {signer.nip && <div>NIP {signer.nip}</div>}
    </div>
  );
}

export const LetterheadPreview: React.FC<LetterheadPreviewProps> = ({
  letter,
  settings,
  letterhead,
  previewNumber,
}) => {
  const displayNumber = letter.letter_number || previewNumber || '____/SDDK04/___/____';
  const formattedDate = `${settings.city_name || 'Jakarta'}, ${formatDateId(letter.letter_date)}`;
  const pageCfg = letter.page_config || null;
  const metrics = getPaperMetrics(pageCfg, letter.paper_size);

  const rawBody = letter.body_html || '';
  const bodyChunks = rawBody.split(/<!--\s*pagebreak\s*-->|<hr[^>]*data-pagebreak="true"[^>]*\/?>/i);
  const totalPages = Math.max(1, bodyChunks.length);
  const kopFirstOnly = letter.kop_first_page_only !== 0 && pageCfg?.kopFirstPageOnly !== false;

  const tableData = letter.table_data;
  const hasTable = Boolean(tableData && tableData.enabled && tableData.columns?.length > 0);
  const signers = Array.isArray(letter.signers) ? letter.signers : [];
  const isMultiGrid = signers.length > 1;

  const fontSizePt = pageCfg?.fontSizePt ?? 11;
  const lineHeight = pageCfg?.lineHeight ?? 1.42;

  return (
    <div className="space-y-4">
      {bodyChunks.map((chunkHtml, pageIdx) => {
        const isFirstPage = pageIdx === 0;
        const isLastPage = pageIdx === totalPages - 1;
        const sanitizedChunk = DOMPurify.sanitize(chunkHtml || '', {
          ALLOWED_TAGS: ['p', 'br', 'b', 'strong', 'i', 'em', 'u', 'ol', 'ul', 'li', 'div', 'span'],
          ALLOWED_ATTR: ['style', 'class'],
        });

        return (
          <div
            key={pageIdx}
            className={`print-only-sheet bg-white text-black mx-auto border border-slate-200 shadow-sm flex flex-col justify-between ${
              pageIdx > 0 ? 'letter-page-break' : ''
            }`}
            style={{
              width: '100%',
              maxWidth: `${metrics.widthMm}mm`,
              minHeight: `${metrics.heightMm}mm`,
              paddingTop: `${pageCfg?.marginTopMm ?? 14}mm`,
              paddingRight: `${pageCfg?.marginRightMm ?? 18}mm`,
              paddingBottom: `${pageCfg?.marginBottomMm ?? 16}mm`,
              paddingLeft: `${pageCfg?.marginLeftMm ?? 18}mm`,
              fontFamily:
                letterhead?.font_family === 'sans'
                  ? 'Arial, Helvetica, sans-serif'
                  : '"Times New Roman", Times, Georgia, serif',
              fontSize: `${fontSizePt}pt`,
              lineHeight,
            }}
          >
            <div>
              {/* Running Header for page 2+ */}
              {!isFirstPage && pageCfg?.headerText && (
                <div className="text-[10pt] text-slate-600 border-b border-slate-300 pb-1 mb-3 flex justify-between">
                  <span>{pageCfg.headerText}</span>
                  <span>No. {displayNumber}</span>
                </div>
              )}

              {/* Kop Surat */}
              {(isFirstPage || !kopFirstOnly) &&
                letter.letterhead_id !== -1 &&
                !pageCfg?.hideLetterhead &&
                renderKopBlock(letterhead, settings)}

              {/* Header Surat (Halaman 1) */}
              {isFirstPage && (
                letter.layout_style === 'centered_title' ? (
                  <div className="text-center mt-4 mb-4">
                    <div className="font-bold text-[14.5px] underline uppercase tracking-wide">
                      {letter.subject || letter.letter_type || 'SURAT KETERANGAN'}
                    </div>
                    <div className="text-[13.5px] mt-0.5">No. {displayNumber}</div>
                  </div>
                ) : (
                  <div className="mt-3 mb-4">
                    <div className="flex justify-between items-start gap-6">
                      <table className="text-[13.5px] border-collapse">
                        <tbody>
                          <tr>
                            <td className="pr-3 py-0.5 align-top">Nomor</td>
                            <td className="pr-2 py-0.5 align-top">:</td>
                            <td className="py-0.5 align-top">{displayNumber}</td>
                          </tr>
                          <tr>
                            <td className="pr-3 py-0.5 align-top">Sifat</td>
                            <td className="pr-2 py-0.5 align-top">:</td>
                            <td className="py-0.5 align-top">{letter.nature || 'Biasa'}</td>
                          </tr>
                          <tr>
                            <td className="pr-3 py-0.5 align-top">Lampiran</td>
                            <td className="pr-2 py-0.5 align-top">:</td>
                            <td className="py-0.5 align-top">{letter.attachment_text || '-'}</td>
                          </tr>
                          <tr>
                            <td className="pr-3 py-0.5 align-top">Hal</td>
                            <td className="pr-2 py-0.5 align-top">:</td>
                            <td className="py-0.5 align-top font-bold">{letter.subject || '-'}</td>
                          </tr>
                        </tbody>
                      </table>

                      <div className="text-[13.5px] max-w-[260px]">
                        <div className="whitespace-nowrap mb-2">{formattedDate}</div>
                        {letter.recipient_name && (
                          <div>
                            <div>Kepada</div>
                            <div>Yth. {letter.recipient_name}</div>
                            {letter.recipient_address && (
                              <div className="whitespace-pre-line">{letter.recipient_address}</div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )
              )}

              {/* Pembuka */}
              {isFirstPage && letter.opening_salutation && (
                <div className="mb-2.5 text-justify">{letter.opening_salutation}</div>
              )}

              {/* Isi Surat */}
              <div
                className="letter-rich-body space-y-2 text-justify [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6"
                dangerouslySetInnerHTML={{ __html: sanitizedChunk }}
              />

              {/* Tabel & Penutup & Tanda Tangan di Halaman Terakhir */}
              {isLastPage && hasTable && tableData && renderLetterTable(tableData)}

              {isLastPage && letter.closing_text && (
                <div className="mt-3 text-justify">{letter.closing_text}</div>
              )}

              {isLastPage && (
                isMultiGrid ? (
                  <div className="mt-6 space-y-5">
                    {(() => {
                      const topLeft = signers.find((s) => s.slot === 'top_left');
                      const topRight = signers.find((s) => s.slot === 'top_right');
                      const bottomCenter = signers.find((s) => s.slot === 'bottom_center' || s.slot === 'center');
                      const bottomLeft = signers.find((s) => s.slot === 'bottom_left');
                      const bottomRight = signers.find((s) => s.slot === 'bottom_right');
                      const handledIds = new Set(
                        [topLeft, topRight, bottomCenter, bottomLeft, bottomRight].filter(Boolean).map((s) => s!.id),
                      );
                      const extras = signers.filter((s) => !handledIds.has(s.id));
                      return (
                        <>
                          {(topLeft || topRight) && (
                            <div className="grid grid-cols-2 gap-8">
                              <div>{topLeft && renderSignerBlock(topLeft, letter, settings, formattedDate)}</div>
                              <div>{topRight && renderSignerBlock(topRight, letter, settings, formattedDate)}</div>
                            </div>
                          )}
                          {bottomCenter && (
                            <div className="flex justify-center pt-1">
                              {renderSignerBlock(bottomCenter, letter, settings, formattedDate, true)}
                            </div>
                          )}
                          {(bottomLeft || bottomRight) && (
                            <div className="grid grid-cols-2 gap-8">
                              <div>{bottomLeft && renderSignerBlock(bottomLeft, letter, settings, formattedDate)}</div>
                              <div>{bottomRight && renderSignerBlock(bottomRight, letter, settings, formattedDate)}</div>
                            </div>
                          )}
                          {extras.length > 0 && (
                            <div className="grid grid-cols-2 gap-8">
                              {extras.map((sg) => renderSignerBlock(sg, letter, settings, formattedDate))}
                            </div>
                          )}
                        </>
                      );
                    })()}
                    {pageCfg?.inspectorCheckBoxText && (
                      <div className="flex justify-end pt-2">
                        <div className="border border-black px-3 py-1.5 text-[12px]">
                          {pageCfg.inspectorCheckBoxText}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="mt-7 flex justify-end">
                    <div className="w-[260px] text-[14px]">
                      {letter.layout_style === 'centered_title' && <div>{formattedDate}</div>}
                      <div>{letter.signer_title || settings.signer_title || 'Kepala SD Negeri Duri Kosambi 04 Pg'}</div>

                      <div className="relative h-[70px] my-1 flex items-center">
                        {letter.include_stamp === 1 && settings.stamp_image_path && (
                          <img
                            src={settings.stamp_image_path}
                            alt="Stempel Sekolah"
                            className="h-16 object-contain opacity-85 -ml-5"
                          />
                        )}
                        {letter.include_digital_signature === 1 && settings.signature_image_path && (
                          <img
                            src={settings.signature_image_path}
                            alt="Tanda Tangan"
                            className="h-14 object-contain ml-2"
                          />
                        )}
                      </div>

                      <div className="font-bold">{letter.signer_name || settings.signer_name || 'Sukaesih, S.Pd.'}</div>
                      {letter.signer_nip && <div>NIP. {letter.signer_nip}</div>}
                    </div>
                  </div>
                )
              )}

              {isLastPage && letter.cc_list && letter.cc_list.trim() && (
                <div className="mt-6 text-[12.5px]">
                  <div className="font-bold">Tembusan:</div>
                  <ol className="list-decimal pl-5 mt-1">
                    {letter.cc_list
                      .split('\n')
                      .map((s) => s.trim())
                      .filter(Boolean)
                      .map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                  </ol>
                </div>
              )}
            </div>

            {/* Footer & Page Numbers */}
            {(pageCfg?.footerText || pageCfg?.showPageNumbers) && (
              <div className="mt-6 pt-2 border-t border-slate-200 text-[9.5pt] text-slate-500 flex justify-between">
                <span>{pageCfg?.footerText || ''}</span>
                {pageCfg?.showPageNumbers && <span>Halaman {pageIdx + 1} dari {totalPages}</span>}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
